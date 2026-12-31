# OpenStudy plan

Upload a course's slides. Get topics, notes, quizzes and practice exams in the format you describe, with an AI tutor that sees what is on your screen.

## Decisions

| Question | Choice | Why |
|---|---|---|
| Where does it run? | One Cloudflare Worker with static files | Cheap, simple to deploy, no servers |
| Where is my data? | In the browser (IndexedDB), with backup to a file | No accounts, and nobody's course slides sit on a server |
| Which AI? | Bring your own key: OpenCode Go, OpenCode, OpenRouter, OpenAI, Anthropic, Google, DeepSeek, Mistral, xAI, Groq, Together, Moonshot, Z.AI, Cerebras | They all accept the same request format, so one small proxy covers them |
| What about subscriptions such as ChatGPT or Copilot? | Local only, through OpenCode | They use a personal sign-in that OpenCode handles. A hosted site should not |
| What does the Worker do? | Checks the request, forwards it to an allowed provider, passes the stream back untouched | The key is forwarded and never stored or logged |
| UI | React and Kumo components, light and dark | Clean, minimal, accessible |

Trade-offs: data does not sync between devices, and generation needs the tab open. Each topic is saved as it finishes, so it can continue later.

## How studying works

1. **Upload** PDFs. Text is read in the browser. Scanned pages are read by the model if it accepts images.
2. **Topics**: the model splits the course into topics, each tied to slide numbers.
3. **Per topic**: notes that cite slides, and multiple-choice questions.
4. **Check**: the model answers each new question again without seeing the key. Questions where it disagrees are dropped.
5. **Quiz**: pick topics and length. Missed questions come back.
6. **Exam**: describe the format in your own words, review the parsed structure, then take it with a timer. Multiple choice is marked by code, written answers by the model against a marking guide.
7. **Ask AI**: a resizable panel that sees the slide (with your drawings), question or notes on screen.

## Steps

- [x] Scaffold, Worker proxy, local OpenCode bridge
- [x] Storage, PDF reading, model settings
- [ ] Course list, upload, generation pipeline
- [ ] Slide viewer with annotations
- [ ] Notes, quiz, exam
- [ ] AI panel
- [ ] Tests, README, deploy dry run

## Later, maybe

- Sync between devices (accounts, D1 and R2)
- PowerPoint upload (needs converting; export to PDF for now)
- Spaced repetition
