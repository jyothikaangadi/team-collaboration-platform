<<<<<<< HEAD
# TeamSync - Team Collaboration Platform

A full-stack web app for distributed teams: **chat, file sharing and collaborative work** in one place.

## Features
| Requirement | Feature | Tech |
|---|---|---|
| Accounts | Register / log in, passwords hashed | bcryptjs, JWT |
| Communication | Chat channels (3 default + create your own), live "online now" list | Socket.IO |
| File sharing | Drag-and-drop upload (10 MB max), download, delete own files | Multer, Drag and Drop API |
| Collaborative work | Kanban board (To do / In progress / Done) | REST API + CSS Grid |
| Collaborative work | Shared notes with debounced autosave | `PUT /api/notes` |
| Real-time | Every change appears instantly on other users' screens | Socket.IO events |
| Storage | Data survives restarts | SQLite (better-sqlite3) |

## Run it in VS Code
1. Install **Node.js LTS** (https://nodejs.org) and check with `node -v`.
2. Unzip, then in VS Code: **File > Open Folder** and choose the `teamsync` folder.
3. Open the terminal (**Ctrl + `**) and run:
   ```bash
   npm install
   npm run dev
   ```
4. Open **http://localhost:3000**. Create an account.
5. To test collaboration, open a second **private/incognito window**, create another account, and chat, drop files, move tasks and edit notes. Both windows update live.
6. Other devices on the same Wi-Fi can use `http://<your-computer-ip>:3000`.

`npm run dev` restarts the server when you edit code. `npm start` runs it normally.
To use a different port: `PORT=4000 npm start` (macOS/Linux) or `$env:PORT=4000; npm start` (PowerShell).

## Folder structure
```
teamsync/
├── server/
│   ├── server.js    # Express + Socket.IO setup, chat events, presence
│   ├── routes.js    # REST API: auth, channels, tasks, files, notes
│   ├── auth.js      # bcrypt hashing, JWT sign/verify, requireAuth middleware
│   └── db.js        # SQLite connection and table creation
├── public/
│   ├── index.html   # login screen + app layout
│   ├── css/style.css
│   └── js/app.js    # all frontend logic
├── uploads/         # uploaded files are saved here
├── package.json
└── .gitignore
```

## REST API (all routes except auth need `Authorization: Bearer <token>`)
| Method | Route | Purpose |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | Get a token |
| GET / POST | /api/channels | List / create channels |
| GET | /api/messages/:channel | Last 200 messages |
| GET / POST | /api/tasks | List / add tasks |
| PATCH / DELETE | /api/tasks/:id | Move / delete a task |
| GET / POST | /api/files | List / upload (multipart field `file`) |
| GET | /api/files/:id/download | Download |
| DELETE | /api/files/:id | Delete (uploader only) |
| GET / PUT | /api/notes | Read / save shared notes |

Socket.IO events: `chat:send` (client to server), `chat:new`, `tasks:changed`, `files:changed`, `channels:changed`, `notes:updated`, `presence` (server to clients).

## Git and GitHub
```bash
git init
git add .
git commit -m "feat: TeamSync full-stack platform"
git branch -M main
git remote add origin https://github.com/<your-username>/teamsync.git
git push -u origin main
```
Use **GitLens** to browse history and **Live Share** to code together.

## How to explain it (viva notes)
- **Request flow:** browser `fetch('/api/tasks')` > Express router in `routes.js` > SQL query > JSON response.
- **Real-time:** after a change, the server calls `io.emit('tasks:changed')`; every connected browser re-fetches that data.
- **Login:** the password is hashed with bcrypt (never stored as text). After login the server gives a JWT; the browser sends it with every request and when opening the Socket.IO connection. `requireAuth` and `io.use(...)` reject missing or fake tokens.
- **Security:** `textContent` stops XSS; `?` placeholders in SQL stop SQL injection; input is validated on the server; Multer limits file size.
- **Event delegation:** one click listener on `document` handles buttons that are created dynamically.
- **Debounce:** notes save once, 600 ms after you stop typing, not on every key press.
- **Why SQLite:** one file, no install, and data persists across restarts.

## Before deploying
Set a strong secret: `JWT_SECRET=some-long-random-string`. Use HTTPS, and move to a hosted database if the team is large.
=======
# team-collaboration-platform
Team Collaboration Platform – Hackathon
>>>>>>> 43797094483118ccf55cf0d61c72f06ce69d8efa
