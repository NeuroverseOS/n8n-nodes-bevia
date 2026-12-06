// Bevia.node.ts — two actions against the Bevia engine on the person's
// own computer.
//
//   Send to Bevia  POST /intake/capture — the capture door the phone
//                  page and every paired sensor use. Words, who said
//                  them, the date and a link to the source.
//   Ask Bevia      POST /query — the Ask door the phone page uses. The
//                  answer with what it cited, general knowledge marked.
//
// This node is a transport. It composes nothing: each action returns
// what the door returned. There is no action that reads the World, its
// map or its records; Bevia gives answers with citations, never the
// World itself.

import {
  type IDataObject,
  type IExecuteFunctions,
  type IHttpRequestOptions,
  type INodeExecutionData,
  type INodeProperties,
  type INodeType,
  type INodeTypeDescription,
  type JsonObject,
  NodeApiError,
  NodeConnectionTypes,
  NodeOperationError,
} from 'n8n-workflow';

import { engineBase } from '../../credentials/BeviaEngineApi.credentials';

const CREDENTIAL = 'beviaEngineApi';

/** The engine bounds one question at 75 seconds; wait a little longer so
 *  its own "couldn't answer in time" reply is what the workflow sees. */
const ASK_TIMEOUT_MS = 90_000;

const onlySend = { show: { operation: ['send'] } };
const onlyAsk = { show: { operation: ['ask'] } };

const properties: INodeProperties[] = [
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    options: [
      {
        name: 'Ask Bevia',
        value: 'ask',
        description: 'Ask a question and get the answer with what it cited',
        action: 'Ask bevia a question',
      },
      {
        name: 'Send to Bevia',
        value: 'send',
        description: 'Send words in, with who said them, the date and a link to the source',
        action: 'Send words to bevia',
      },
    ],
    default: 'send',
  },

  // ── Send to Bevia ─────────────────────────────────────────────────
  {
    displayName: 'Words',
    name: 'words',
    type: 'string',
    typeOptions: { rows: 6 },
    default: '',
    required: true,
    description: 'The words to send: a note, a message, a conversation, a document',
    displayOptions: onlySend,
  },
  {
    displayName: 'Who Said It',
    name: 'saidBy',
    type: 'options',
    options: [
      { name: 'Me', value: 'me', description: 'These are your own words' },
      { name: 'Not Stated', value: 'unstated', description: 'Send no speaker' },
      { name: 'Someone Else', value: 'other', description: 'Name the person or thing that said them' },
    ],
    default: 'unstated',
    description: 'Who said or wrote the words. Bevia takes this as stated and never guesses it.',
    displayOptions: onlySend,
  },
  {
    displayName: 'Their Name',
    name: 'speakerName',
    type: 'string',
    default: '',
    required: true,
    description: 'The name of who said or wrote the words',
    displayOptions: { show: { operation: ['send'], saidBy: ['other'] } },
  },
  {
    displayName: 'Date',
    name: 'date',
    type: 'dateTime',
    default: '',
    description: 'When the words were said or written. Leave empty when the source gives no date; Bevia still records when they came in.',
    displayOptions: onlySend,
  },
  {
    displayName: 'Source Link',
    name: 'sourceLink',
    type: 'string',
    default: '',
    placeholder: 'https://…',
    description: 'A link back to where the words live. Bevia keeps the link, not a copy of the source.',
    displayOptions: onlySend,
  },
  {
    displayName: 'Source Name',
    name: 'sourceName',
    type: 'string',
    default: 'n8n',
    required: true,
    description: 'The one source this workflow feeds, for example "email", "rss:myblog" or "meeting notes"',
    displayOptions: onlySend,
  },
  {
    displayName: 'Thread ID',
    name: 'threadId',
    type: 'string',
    default: '',
    description: 'The source\'s own ID for the thread or item these words belong to. Words sent under the same ID are read as one source. Empty: one thread per source name per day.',
    displayOptions: onlySend,
  },

  // ── Ask Bevia ─────────────────────────────────────────────────────
  {
    displayName: 'Question',
    name: 'question',
    type: 'string',
    typeOptions: { rows: 3 },
    default: '',
    required: true,
    description: 'The question to ask. The key must be paired with "Ask and send notes".',
    displayOptions: onlyAsk,
  },
];

export class Bevia implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Bevia',
    name: 'bevia',
    icon: { light: 'file:bevia.svg', dark: 'file:bevia.dark.svg' },
    group: ['transform'],
    version: 2,
    description: 'Send words to your Bevia, or ask it a question and get the answer with what it cited',
    subtitle: '={{$parameter["operation"] === "ask" ? "Ask Bevia" : "Send to Bevia"}}',
    defaults: { name: 'Bevia' },
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    credentials: [{ name: CREDENTIAL, required: true }],
    usableAsTool: true,
    properties,
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const out: INodeExecutionData[] = [];
    const creds = await this.getCredentials(CREDENTIAL);
    const base = engineBase(creds.address, creds.port);

    for (let i = 0; i < items.length; i++) {
      try {
        const operation = this.getNodeParameter('operation', i) as string;
        let request: IHttpRequestOptions;

        if (operation === 'send') {
          const words = this.getNodeParameter('words', i, '') as string;
          if (!words.trim()) throw new NodeOperationError(this.getNode(), 'There are no words to send.', { itemIndex: i });
          const saidBy = this.getNodeParameter('saidBy', i, 'unstated') as string;
          const date = this.getNodeParameter('date', i, '') as string;
          const sourceLink = (this.getNodeParameter('sourceLink', i, '') as string).trim();
          const sourceName = (this.getNodeParameter('sourceName', i, 'n8n') as string).trim() || 'n8n';
          const givenThread = (this.getNodeParameter('threadId', i, '') as string).trim();

          // Sent exactly as stated: 'user' is the person's own words (what the
          // phone page sends); a name is that name; not stated sends none.
          const turn: IDataObject = { text: words };
          if (saidBy === 'me') turn.speaker = 'user';
          if (saidBy === 'other') {
            const name = (this.getNodeParameter('speakerName', i, '') as string).trim();
            if (!name) throw new NodeOperationError(this.getNode(), 'Name who said the words, or choose "Not Stated".', { itemIndex: i });
            turn.speaker = name;
          }
          // The words' own date only when one is given; never a guessed one.
          if (date) {
            const at = new Date(date);
            if (Number.isNaN(at.getTime())) throw new NodeOperationError(this.getNode(), `"${date}" is not a date.`, { itemIndex: i });
            turn.emitted_at = at.toISOString();
          }

          const now = new Date().toISOString();
          // n8n is the carrier; Source Name is the one source this workflow
          // feeds. The door requires it of a carrier.
          const capture: IDataObject = {
            conversation: [turn],
            thread_id: givenThread || `n8n:${sourceName}:${now.slice(0, 10)}`,
            captured_at: now,
            source_platform: 'n8n',
            source_label: sourceName,
          };
          if (sourceLink) capture.source_url = sourceLink;
          request = { method: 'POST', url: `${base}/intake/capture`, body: { capture }, json: true };
        } else if (operation === 'ask') {
          const question = (this.getNodeParameter('question', i, '') as string).trim();
          if (!question) throw new NodeOperationError(this.getNode(), 'There is no question to ask.', { itemIndex: i });
          request = { method: 'POST', url: `${base}/query`, body: { question }, json: true, timeout: ASK_TIMEOUT_MS };
        } else {
          throw new NodeOperationError(this.getNode(), `Unknown operation "${operation}".`, { itemIndex: i });
        }

        let response: unknown;
        try {
          response = await this.helpers.httpRequestWithAuthentication.call(this, CREDENTIAL, request);
        } catch (err) {
          // Bevia's own reply (busy, paused, timed out, key not taken) is the message.
          throw new NodeApiError(this.getNode(), err as JsonObject, { itemIndex: i });
        }
        // What the door returned, unchanged.
        out.push({ json: response as IDataObject, pairedItem: { item: i } });
      } catch (err) {
        // Bevia's own reply and this node's own messages pass as they are.
        const failure =
          err instanceof NodeApiError || err instanceof NodeOperationError
            ? err
            : new NodeOperationError(this.getNode(), err as Error, { itemIndex: i });
        if (!this.continueOnFail()) throw failure;
        out.push({ json: { error: (err as Error).message }, pairedItem: { item: i } });
      }
    }

    return [out];
  }
}
