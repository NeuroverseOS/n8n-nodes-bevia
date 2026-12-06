// BeviaTrigger.node.ts — "Bevia changed": starts a workflow when Bevia
// names a new area of the map or writes a dossier again.
//
//   GET /changes/names?since=<time>  — the names of what changed since
//                                      that time, and nothing else.
//
// Each item is { kind, name, at }: what changed, its name and when.
// There is no text from the World, no ID and no link in it. A workflow
// that wants to know more asks with the Ask Bevia action.
//
// n8n polls on the schedule set on the node. The first poll only notes
// the time; nothing from before the workflow was turned on is replayed.
// The key must be paired with "Ask and send notes".

import {
  type IDataObject,
  type INodeExecutionData,
  type INodeType,
  type INodeTypeDescription,
  type IPollFunctions,
  type JsonObject,
  NodeApiError,
  NodeConnectionTypes,
  NodeOperationError,
} from 'n8n-workflow';

import { engineBase } from '../../credentials/BeviaEngineApi.credentials';

const CREDENTIAL = 'beviaEngineApi';

/** A test run in the editor looks back this far, so there is something to see. */
const TEST_LOOK_BACK_MS = 7 * 86_400_000;
/** Bevia gives at most 200 of each kind per answer; read on at most this many times in one poll. */
const MAX_PAGES = 10;

interface ChangesAnswer {
  changes?: Array<{ kind: string; name: string; at: string }>;
  as_of?: string;
  more?: boolean;
}

export class BeviaTrigger implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Bevia Trigger',
    name: 'beviaTrigger',
    icon: { light: 'file:bevia.svg', dark: 'file:bevia.dark.svg' },
    group: ['trigger'],
    version: 1,
    description: 'Starts when Bevia names a new area of your map or writes a dossier again. Gives the name only.',
    subtitle: 'Bevia changed',
    defaults: { name: 'Bevia Trigger' },
    polling: true,
    inputs: [],
    outputs: [NodeConnectionTypes.Main],
    credentials: [{ name: CREDENTIAL, required: true }],
    properties: [
      {
        displayName: 'Start On',
        name: 'events',
        type: 'multiOptions',
        options: [
          {
            name: 'Dossier Updated',
            value: 'dossier.updated',
            description: 'Bevia wrote one of your dossiers again',
          },
          {
            name: 'New Region',
            value: 'region.new',
            description: 'Bevia named a new area of your map',
          },
        ],
        default: ['region.new', 'dossier.updated'],
        required: true,
        description:
          'What starts the workflow. Each item carries the kind, the name and the time, and nothing from your World. The key must be paired with "Ask and send notes".',
      },
    ],
  };

  async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
    const events = this.getNodeParameter('events', []) as string[];
    if (!events.length) throw new NodeOperationError(this.getNode(), 'Choose at least one thing to start on.');

    const creds = await this.getCredentials(CREDENTIAL);
    const url = `${engineBase(creds.address, creds.port)}/changes/names`;
    const ask = async (qs: IDataObject): Promise<ChangesAnswer> => {
      try {
        return (await this.helpers.httpRequestWithAuthentication.call(this, CREDENTIAL, {
          method: 'GET',
          url,
          qs,
          json: true,
        })) as ChangesAnswer;
      } catch (err) {
        // Bevia's own reply (closed, key not taken, key may only send notes) is the message.
        throw new NodeApiError(this.getNode(), err as JsonObject);
      }
    };

    const state = this.getWorkflowStaticData('node') as { since?: string };
    const testing = this.getMode() === 'manual';
    let since = testing ? new Date(Date.now() - TEST_LOOK_BACK_MS).toISOString() : state.since;

    // First poll: note the time Bevia gives and start from there.
    if (!since) {
      const head = await ask({});
      state.since = head.as_of ?? new Date().toISOString();
      return null;
    }

    const found: IDataObject[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const answer = await ask({ since, kinds: events.join(',') });
      for (const c of answer.changes ?? []) found.push({ kind: c.kind, name: c.name, at: c.at });
      if (answer.as_of) since = answer.as_of;
      if (!answer.more) break;
    }
    // A test run never moves the place the live workflow reads on from.
    if (!testing) state.since = since;

    return found.length ? [this.helpers.returnJsonArray(found)] : null;
  }
}
