# OpenStudy

An open source AI studying tool, similar to NotebookLM. Made because vibecoding a studying tool is more fun than actually studying xd

Add your course slides and get notes that cite them, flashcards, quizzes, and practice exams in the format of your real one. An AI tutor sees the page you are on, including your drawings. It runs on your computer and opens in your browser.

![Demo: adding slides, asking the AI about a drawing, a quiz, flashcards and a practice exam](docs/demo.gif)

The demo skips the waiting: this course took about 25 seconds to write. There is also a [sharper video](docs/demo.mp4).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/slides-dark.png">
  <img alt="A slide with a circle drawn on it, and the AI tutor explaining the circled part" src="docs/slides.png">
</picture>

| | |
|---|---|
| ![Notes with slide numbers](docs/notes.png) **Notes:** every claim links to its slide | ![A quiz question with its explanation](docs/quiz.png) **Quiz:** every answer is explained |
| ![A flashcard](docs/flashcards.png) **Flashcards:** the ones you know come back less often | ![The exam structure to check before it is written](docs/exam-setup.png) **Your exam format:** describe it, then check what was understood |

No slides at hand? Try it with the [sample lecture](docs/sample-slides.pdf) from the pictures.

## Start

You need [Node](https://nodejs.org) 22.13 or newer and [OpenCode](https://opencode.ai) with at least one provider connected (`opencode auth login`).

```sh
npx openstudy-app
```

It opens http://localhost:5199. Stop it with Ctrl+C. Use another port with `npx openstudy-app --port 5300`. The package is called `openstudy-app` because `openstudy` on npm is a different project.

To add PowerPoint or Word files, install [LibreOffice](https://www.libreoffice.org). PDFs work without it.

## Why it runs locally and works with OpenCode

[OpenCode](https://opencode.ai) is an open source coding agent, and it has a server mode (`opencode serve`) that lets other programs on your computer use it. OpenStudy starts that server in the background and sends it your questions and slides. OpenCode passes them to the model you picked, using the login it already has, and sends the answer back.

That is why there are no API keys to paste here, and why you can use the providers and subscriptions you already have. OpenStudy is a separate project, not made by or affiliated with OpenCode.

This only works because OpenStudy runs on your own computer, where OpenCode and its login are. A hosted website could not reach them. It also means no account, no hosting costs, and your slides and results stay in a folder on your disk. The AI models themselves still run at the provider you pick, so you need an internet connection for anything that uses AI.

## Models

Every model from every provider you connected in OpenCode is listed, including subscriptions such as OpenCode Go. Pick one in Settings or in the AI panel. The app never reads your keys: it asks OpenCode, with all of OpenCode's tools turned off.

There is no login in the app because it uses the one saved in OpenCode on your computer. If you already use OpenCode, it works right away and counts towards your own plan. Anyone else who runs OpenStudy needs their own OpenCode login. To add a provider, run `opencode auth login`, then press "Check again" in Settings.

"OpenCode free models" work without a login but have a small usage limit. When it runs out, the app says so. They are fine for trying it out, but for whole courses connect a provider.

OpenCode Go is described as a plan for coding agents, so check its terms if you plan to use it heavily here.

## Languages

The app is in English or European Portuguese. You can also choose the language of your notes, flashcards, questions and exams separately, so English slides can give you Portuguese notes. Both are in Settings.

## Your data

Everything is in the `.openstudy` folder in your home folder: one database and your PDFs. Copy the folder to back it up. Slide text, and images of pages when needed, go to the AI provider you picked. Nothing else leaves your computer, and other devices on your network cannot open the app.

AI can be wrong. A second pass drops quiz questions with doubtful answers, and notes link to the slides so you can check them.

## Computers it works on

Linux, macOS and Windows. Each change is checked on all three.

## Development

```sh
git clone https://github.com/jose-carlos-sousa/openstudy
cd openstudy
npm install
npm start
```

Run this way, your data is in the project's `data` folder instead. `npm run dev` starts it with live reload on port 5200. `npm test` checks types and runs the tests. See [PLAN.md](PLAN.md) for the design.

## Licence

[MIT](LICENSE)
