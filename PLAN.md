# OpenStudy plan

Upload a course's slides. Get topics, notes, flashcards, quizzes and practice exams in the format you describe, with an AI tutor that sees what is on your screen.

## Decisions

| Question | Choice | Why |
|---|---|---|
| Where does it run? | On your computer, in the browser | No hosting, accounts or keys to manage |
| Where is my data? | The `data` folder: SQLite and the PDF files | Survives clearing the browser, easy to back up |
| Which AI? | Any provider connected in OpenCode | Subscriptions work, and OpenCode handles the logins |
| Which model first? | A fast, cheap one that can see images | A course took 34 s with GPT-6 Luna. DeepSeek V4.1 Flash was several times slower when tested |
| PowerPoint? | Converted by LibreOffice | Free, and keeps the layout |
| UI | React and Kumo components, light and dark | Clean, minimal, accessible |

Generation needs the tab open. Each topic is saved as it finishes, so it can continue later.

## How studying works

1. **Upload** slides. Text is read in the browser. Scanned pages are read by the model if it accepts images.
2. **Topics**: the model splits the course into topics, each tied to slide numbers.
3. **Per topic**: notes that cite slides, flashcards, and multiple-choice questions.
4. **Check**: the model answers each new question again without seeing the key. Questions where it disagrees are dropped.
5. **Flashcards**: known cards return after 1, 3, 7, 16, then 35 days. Forgotten ones return in the same session. You can add and edit cards.
6. **Quiz**: pick topics and length. Missed questions come back.
7. **Exam**: describe the format in your own words, review the parsed structure, then take it with a timer. Multiple choice is marked by code, written answers by the model against a marking guide.
8. **Ask AI**: a resizable panel that sees the slide (with your drawings), question or notes on screen.

## Code

- `server/`: the local server, storage and the OpenCode connection
- `shared/`: types used by both sides
- `src/`: the app

## Steps

- [x] Scaffold and OpenCode connection
- [x] Local server and storage
- [x] Course list, upload, PowerPoint conversion, generation pipeline
- [x] Slide viewer with annotations
- [x] Notes, quiz, exam
- [x] AI panel
- [x] Tests, README
- [x] Flashcards with spaced repetition
