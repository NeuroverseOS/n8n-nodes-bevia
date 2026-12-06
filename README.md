# n8n-nodes-bevia

An [n8n community node](https://docs.n8n.io/integrations/community-nodes/)
for [Bevia](https://bevia.co): private AI memory that runs on your own
computer.

Bevia is a free desktop app for Mac and Windows. It reads what you point
it at (notes, documents, AI chats, meetings, feeds) and keeps what they
mean, each piece with a link back to its source and its date. Nothing is
uploaded to us. This package connects an n8n workflow to it:

- **Send to Bevia**: send words in from any workflow (an email, a
  meeting transcript, an RSS item, a form answer, a chat message), with
  who said them, the date and a link to the source.
- **Ask Bevia**: ask a question and get the answer with what it cited,
  each with its source and date. The node can also be given to an n8n
  AI Agent as a tool (self-hosted n8n allows community nodes as tools
  when `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true` is set).
- **Bevia Trigger**: start a workflow when Bevia names a new area of
  your map or updates a dossier. It gives the name only.

That is all it does. It does not read out your World, its map or its
records. Bevia gives answers with citations, never the World itself.

## Self-hosted n8n only

**Bevia runs on your computer, so n8n Cloud cannot reach it.** A
workflow hosted on n8n Cloud has no path to a program on your computer,
and Bevia does not open one. Use a self-hosted n8n:

- **On the same computer as Bevia.** This is the simple case. The
  address stays `http://127.0.0.1`.
- **On your own other machine**, through Bevia's "Reach from my other
  devices" switch (Settings → Keys). The switch works over a private
  network that joins your own devices. Nothing goes through Bevia's
  servers.

Bevia has to be open, and the computer on and awake, for a workflow to
get through.

| | |
|---|---|
| Works with | Self-hosted n8n; Bevia newer than 0.3.54 |
| Does not work with | n8n Cloud |
| Account | None. No sign-up, no API key to buy |
| Runtime dependencies | None |
| License | MIT (this node). The Bevia app is free to use and not open source |

## Install

1. Get the free Bevia app at [bevia.co](https://bevia.co) (Mac or
   Windows) and open it.
2. In your self-hosted n8n: **Settings → Community Nodes → Install**,
   then enter `n8n-nodes-bevia`.

## Connect

n8n pairs with Bevia the way a phone does: Bevia shows a one-time code,
and n8n exchanges it for a key.

1. In Bevia, open Settings → Into Bevia and find the **Connect n8n**
   card. Choose how long the key lasts (1, 7, 30 or 90 days) and what
   it may do ("Ask and send notes" or "Send notes only"), then press
   Show a code. The card shows the code and the port.
   - n8n on another machine: first turn on "Reach from my other
     devices" (Settings → Keys). That page shows the address of your
     computer on your private network.
2. In n8n, create a **Bevia API** credential:
   - **Engine Address**: `http://127.0.0.1` on the same computer. On
     another machine, the address from "Reach from my other devices",
     without `/phone`.
   - **Port**: the port the card showed.
   - **Pairing Code**: the code.
   - **Permission**: "Ask and Send Notes" or "Send Notes Only".
   - **Name in Bevia**: how this connection is listed in Bevia.
3. Run a workflow. The first request swaps the code for the key. The
   code is used up; n8n keeps the key.

### What the key may do, and for how long

- The key can send notes, or ask and send notes. Nothing else.
- The choice you made on the card in Bevia decides what the key may do.
  Asking for more in the credential does not add it.
- The key ends on the date you chose (1, 7, 30 or 90 days), on the same
  computer and on another machine alike. Renew it in Bevia, in Settings → Keys.
- You can turn the key off in Bevia at any time (Settings → Keys). Turning off every key away from your computer turns off n8n's
  key too, wherever n8n runs.
- This needs a Bevia newer than 0.3.54. On an earlier Bevia, a key paired
  on the same computer holds what the credential asks for and has no
  end date.
- When a key has ended or been turned off, the node fails with a message
  saying so. Show a fresh code in Bevia and put it in the credential.

## Send to Bevia

| Field | What it is |
|---|---|
| Words | The words to send. |
| Who Said It | Me, Someone Else (give the name), or Not Stated. Bevia takes this as stated and never guesses it. |
| Date | When the words were said or written. Leave empty when the source gives none; Bevia still records when they came in. |
| Source Link | A link back to where the words live. Bevia keeps the link, not a copy of the source. |
| Source Name | The one source this workflow feeds, such as `email` or `rss:myblog`. |
| Thread ID | The source's own ID for the thread or item. Words sent under the same ID are read as one source. Empty: one thread per source name per day. |

The node returns Bevia's own reply. Sending never waits on reading:
Bevia takes the words in first and reads them afterwards. If Bevia says
it is busy, nothing was stored; turn on n8n's "Retry On Fail" for the
node so the item is sent again.

## Ask Bevia

| Field | What it is |
|---|---|
| Question | The question. |

The key must be allowed to ask. The node returns exactly what Bevia
returns and adds nothing of its own:

- `answer_md` / `answer_plain`: the answer.
- `cited`: what the answer rests on. Each item has `said`, `source` and
  `date`.
- `general_said`: the lines Bevia said from general knowledge, kept
  apart from what is about you.
- `honest_gaps`, `narrower_questions`, `clarification`: present when
  Bevia could not answer fully, or needs one thing from you first.
- `no_answer_reason`: present when Bevia wrote no answer, with why.

Bevia answers one question at a time. A second question sent while one
is being answered gets a "still answering" reply; send it again. An
answer can take up to about a minute.

## Bevia Trigger

Starts a workflow when something in Bevia changes.

| Start On | When |
|---|---|
| New Region | Bevia named a new area of your map. |
| Dossier Updated | Bevia wrote one of your dossiers again. |

Each item is three fields and nothing else:

- `kind`: `region.new` or `dossier.updated`.
- `name`: the name of the area or the dossier.
- `at`: when it happened.

There is no text from your World in it, no ID and no link. To learn
more, follow the trigger with **Ask Bevia** and ask about the name.

n8n checks on the schedule you set on the node (Poll Times). The first
check only notes the time: nothing from before you turned the workflow
on is replayed. A test run in the editor looks back seven days so there
is something to see.

The key must be paired with "Ask and send notes". The trigger needs
a Bevia newer than 0.3.54.

## Example workflows

- **Email into memory.** Email Trigger (IMAP) → Send to Bevia. Words:
  the message text. Who Said It: Someone Else, with the sender's name.
  Date: the message date. Source Name: `email`. Thread ID: the email's
  thread ID, so replies are read as one conversation.
- **A feed you follow.** RSS Feed Trigger → Send to Bevia. Words: the
  item's text. Source Link: the item's link. Source Name:
  `rss:<the feed>`.
- **Meeting transcripts.** A webhook from your transcription tool → one
  Send to Bevia per speaker turn, with the speaker's name, the meeting's
  date and the meeting's ID as Thread ID.
- **A morning question.** Schedule Trigger → Ask Bevia ("What did I
  decide about the launch this week?") → send `answer_plain` and the
  `cited` list to yourself by email or chat.
- **When a new area appears.** Bevia Trigger (New Region) → Ask Bevia
  ("What does my World hold about {{ $json.name }}?") → your note or
  task app.
- **An agent that checks your record.** AI Agent → Bevia as a tool,
  operation Ask Bevia, so the agent can ask what you already wrote
  before it answers.

## What it does not do

It has no action that lists or exports your World, its map or its
records. The trigger tells a workflow that something changed and its
name; it does not say what changed inside it.

## Privacy

- The node sends requests only to the Bevia address in the credential:
  your own computer, or your own other machine.
- It reads and writes no files and no environment variables.
- It has no analytics and calls no other service.
- Ask Bevia has Bevia write the answer with the AI you chose in the
  Bevia app, under the limits you set there.

## Develop

```bash
npm ci
npm run lint       # n8n's community-node rules
npm run build      # compiles and copies the icons into dist/
npm run dev        # runs n8n with this node loaded
```

Releases are published to npm by GitHub Actions
(`.github/workflows/publish.yml`) with a provenance statement.

## Help

- Bevia: [bevia.co](https://bevia.co) ·
  [n8n guide](https://bevia.co/docs/n8n-integration)
- Questions and bugs:
  [issues](https://github.com/NeuroverseOS/n8n-nodes-bevia/issues)

## License

[MIT](LICENSE)
