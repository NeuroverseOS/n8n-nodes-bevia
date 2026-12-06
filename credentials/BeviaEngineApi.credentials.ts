// Bevia credential: where the person's Bevia runs, and a paired key.
//
// Bevia is a desktop app; its engine runs on the person's own computer.
// There is no account token. n8n pairs the way a phone does: Bevia shows
// a one-time code, and on first use this credential exchanges it for a
// key (POST /pair). n8n keeps the key in the hidden field below; the
// code is spent and never needed again.
//
// What the key may do is decided by Bevia, never here. On the same
// computer or on the person's other machine, the key holds what she
// chose on the code in Bevia (Settings, the Connect n8n card) and ends
// on the date she chose. The key can be turned off in Bevia at any time.
//
// When Bevia stops taking the key (ended, turned off, or it may not do
// what was asked), requests answer 401 and n8n runs the exchange again.
// That fails on the spent code, so the person gets a fresh code from
// Bevia and updates this credential.

import type {
  IAuthenticateGeneric,
  ICredentialDataDecryptedObject,
  ICredentialTestRequest,
  ICredentialType,
  IHttpRequestHelper,
  INodeProperties,
} from 'n8n-workflow';

/** The engine's base URL from the credential's address and port. */
export function engineBase(address: unknown, port: unknown): string {
  let base = String(address ?? '').trim().replace(/\/+$/, '') || 'http://127.0.0.1';
  if (!/^https?:\/\//i.test(base)) base = `http://${base}`;
  const p = Number(port ?? 0);
  // A port already written into the address wins; otherwise the Port field.
  if (/:\d+$/.test(base) || !Number.isFinite(p) || p <= 0) return base;
  return `${base}:${p}`;
}

export class BeviaEngineApi implements ICredentialType {
  name = 'beviaEngineApi';
  displayName = 'Bevia API';
  icon = { light: 'file:bevia.svg', dark: 'file:bevia.dark.svg' } as const;
  documentationUrl = 'https://github.com/NeuroverseOS/n8n-nodes-bevia#readme';

  properties: INodeProperties[] = [
    {
      displayName: 'Engine Address',
      name: 'address',
      type: 'string',
      default: 'http://127.0.0.1',
      required: true,
      description:
        'Where Bevia runs. Keep http://127.0.0.1 when n8n runs on the same computer as Bevia. For n8n on your own other machine, turn on "Reach from my other devices" in Bevia and use the address Bevia shows.',
    },
    {
      displayName: 'Port',
      name: 'port',
      type: 'number',
      default: 0,
      required: true,
      description: 'The port Bevia shows next to the pairing code',
    },
    {
      displayName: 'Pairing Code',
      name: 'pairingCode',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      required: true,
      description:
        'The one-time code Bevia shows in Settings, on the Connect n8n card. It is exchanged for a key on first use. When the key ends or is turned off, get a fresh code in Bevia and put it here.',
    },
    {
      displayName: 'Permission',
      name: 'permission',
      type: 'options',
      options: [
        { name: 'Ask and Send Notes', value: 'ask' },
        { name: 'Send Notes Only', value: 'capture' },
      ],
      default: 'ask',
      description:
        'What this key asks Bevia for. The choice you made on the code in Bevia decides, and asking for more here does not add it.',
    },
    {
      displayName: 'Name in Bevia',
      name: 'deviceName',
      type: 'string',
      default: 'n8n',
      description:
        'How this connection is listed in Bevia. Pairing again under the same name replaces the earlier key.',
    },
    // Filled by preAuthentication with the key POST /pair returns.
    // expirable: on a 401 n8n runs the exchange again.
    {
      displayName: 'Session Token',
      name: 'sessionToken',
      type: 'hidden',
      typeOptions: { expirable: true, password: true },
      default: '',
    },
  ];

  // Exchange the one-time code for the paired key.
  async preAuthentication(
    this: IHttpRequestHelper,
    credentials: ICredentialDataDecryptedObject,
  ): Promise<{ sessionToken: string }> {
    const fresh =
      'Bevia did not give this connection a key. The code may be used or expired, or the key may have ended, been turned off, or may only send notes. Get a fresh code in Bevia and update this credential.';
    let res: { token?: string } | undefined;
    try {
      res = (await this.helpers.httpRequest({
        method: 'POST',
        url: `${engineBase(credentials.address, credentials.port)}/pair`,
        body: {
          code: String(credentials.pairingCode ?? '').trim(),
          name: String(credentials.deviceName ?? '').trim() || 'n8n',
          kind: 'n8n',
          capabilities: credentials.permission === 'capture' ? ['capture'] : ['capture', 'ask'],
        },
        json: true,
      })) as { token?: string };
    } catch (err) {
      const status = (err as { httpCode?: string; response?: { status?: number } })?.response?.status
        ?? Number((err as { httpCode?: string })?.httpCode);
      if (status === 403 || status === 400) throw new Error(fresh);
      throw new Error(
        'Could not reach Bevia. It has to be open on a computer this n8n can reach: the same computer, or your own other machine with "Reach from my other devices" turned on in Bevia.',
      );
    }
    if (!res?.token) throw new Error(fresh);
    return { sessionToken: res.token };
  }

  authenticate: IAuthenticateGeneric = {
    type: 'generic',
    properties: {
      headers: {
        Authorization: '=Bearer {{$credentials.sessionToken}}',
      },
    },
  };

  // GET /health shows the address and port reach a running Bevia. The key
  // itself is proven on the first send or question.
  test: ICredentialTestRequest = {
    request: {
      method: 'GET',
      baseURL:
        '={{ (/^https?:\\/\\//i.test($credentials.address) ? $credentials.address : "http://" + $credentials.address).replace(/\\/+$/, "") + (/:\\d+$/.test($credentials.address.replace(/\\/+$/, "")) ? "" : ":" + $credentials.port) }}',
      url: '/health',
    },
  };
}
