# OpenStudy

Add your course slides and get notes that cite them, quizzes, and practice exams in the format of your real one. An AI tutor sees the page you are on, including your drawings. It runs on your computer and opens in your browser.

## Start

You need [Node](https://nodejs.org) 22.13 or newer and [OpenCode](https://opencode.ai) with at least one provider connected (`opencode auth login`).

```sh
npm install
npm start
```

It opens http://localhost:5199. Stop it with Ctrl+C. Use another port with `PORT=5300 npm start`.

To add PowerPoint or Word files, install [LibreOffice](https://www.libreoffice.org). PDFs work without it.

## Models

Every model from every provider you connected in OpenCode is listed, including subscriptions such as OpenCode Go. Pick one in Settings or in the AI panel. The app never reads your keys: it asks OpenCode, with all of OpenCode's tools turned off.

OpenCode Go is described as a plan for coding agents, so check its terms if you plan to use it heavily here.

## Your data

Everything is in the `data` folder: one database and your PDFs. Copy the folder to back it up. Slide text, and images of pages when needed, go to the AI provider you picked. Nothing else leaves your computer, and other devices on your network cannot open the app.

AI can be wrong. A second pass drops quiz questions with doubtful answers, and notes link to the slides so you can check them.

## Development

`npm run dev` starts it with live reload on port 5200. `npm test` checks types and runs the tests. See [PLAN.md](PLAN.md) for the design.
