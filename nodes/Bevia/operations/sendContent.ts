// Bevia → Content → Send.
// Calls POST /zapier-intake. Use this when a workflow (or an AI agent)
// has a conversation or document Bevia's first-party intakes don't
// cover — a Trello card thread, an Airtable note, a custom chat log,
// an agent's own working notes. Provider-agnostic: anything that
// produces text is welcome into the map.
//
// Auth note: /zapier-intake accepts a token whose surface is 'zapier'
// or 'n8n'. Mint one under the n8n tab at /app/credentials.

import type { INodeProperties } from 'n8n-workflow';

export const sendContentProperties: INodeProperties[] = [
  {
    displayName: 'Content',
    name: 'content',
    type: 'string',
    typeOptions: { rows: 6 },
    default: '',
    required: true,
    description: 'The text to send into Bevia (a conversation, a note, or a document).',
    displayOptions: {
      show: { resource: ['content'], operation: ['send'] },
    },
  },
  {
    displayName: 'Source Label',
    name: 'sourceApp',
    type: 'string',
    default: 'n8n',
    description:
      'The one source this workflow feeds (e.g. "trello-thread", "rss:myblog", "agent-notes"). Provider-agnostic. On the Bevia Local free trial the engine reads one source through n8n — this label is how it knows which; a license opens the rest.',
    displayOptions: {
      show: { resource: ['content'], operation: ['send'] },
    },
  },
  {
    displayName: 'Source Date',
    name: 'sourceDate',
    type: 'dateTime',
    default: '',
    description: 'The original timestamp of the content. Defaults to now when left empty.',
    displayOptions: {
      show: { resource: ['content'], operation: ['send'] },
    },
  },
  {
    displayName: 'Source ID',
    name: 'sourceId',
    type: 'string',
    default: '',
    description: 'An upstream ID used as the thread identifier for dedup and continuity.',
    displayOptions: {
      show: { resource: ['content'], operation: ['send'] },
    },
  },
  {
    displayName: 'Source URL',
    name: 'sourceUrl',
    type: 'string',
    default: '',
    description: 'A URL pointing back at the original content.',
    displayOptions: {
      show: { resource: ['content'], operation: ['send'] },
    },
  },
  {
    displayName: 'Speaker Label',
    name: 'speakerLabel',
    type: 'string',
    default: '',
    description: 'A label for who said or wrote this.',
    displayOptions: {
      show: { resource: ['content'], operation: ['send'] },
    },
  },
];
