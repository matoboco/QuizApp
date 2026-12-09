# QuizBonk

Real-time multiplayer quiz game. Host creates quizzes, players join via PIN and compete for the highest score.

## Screenshots

| Quiz Dashboard | Player — answering on mobile |
|:---:|:---:|
| ![Dashboard](docs/dashboard.png) | ![Player question](docs/player-question.png) |

See [all screenshots](docs/SCREENSHOTS.md) for a complete walkthrough of every screen.

## Features

### Quiz Management (Host)
- Create, edit and delete quizzes with multiple questions
- **5 question types**:
  - **Multiple Choice** - 2-4 answers, one correct
  - **True / False** - two fixed options
  - **Multi Select** - 2-8 answers, multiple correct (with optional partial credit)
  - **Ordering** - 2-8 items, players arrange in the correct order (partial credit)
  - **Number Guess** - player types a number; scored by distance from the correct answer within a tolerance range
- Configurable time limit per question (5-120 seconds)
- Optional description/hint text per question (shown to players below question)
- Up to four images per question (uploaded or by URL), plus an optional timed hint (text and/or images)
- **Picture answers** — in multiple choice, multi select and ordering questions the answers can be pictures instead of text (with an optional caption). It is all or nothing: a question's answers are either all pictures or all text
- **Quiz preview** — try a quiz out without starting a game: the big screen and a player's phone side by side, with simulated players, the real timers, hints and scoring. A **Teams** selector in the preview toolbar shows the same game as played in 2–6 teams. Open it with **Preview** in the quiz editor or in a quiz card's `⋯` menu; nothing is saved and nobody can join
- 8 distinct answer colors and shapes for multi-select/ordering questions
- **Public / Private** quiz visibility — public quizzes are visible to all users, private quizzes are only visible to the owner
- **Quiz duplication** — duplicate your own or any public quiz to create an editable copy
- **Edit lock** — quizzes that have been played at least once become read-only; duplicate to make changes
- **Public quiz browser** — "Public Quizzes" tab on the dashboard shows all public quizzes from other users with View, Duplicate, and Export actions
- **Export / Import** quizzes as plain-text `.quiz.txt` files — human-readable, editable in any text editor, round-trip safe

### Real-time Gameplay
- Host generates a unique 6-digit PIN for each game session
- Players join with PIN + nickname (no registration required)
- QR code on lobby screen for quick join
- Live player list with connection status
- Automatic game flow: question → answers → results → leaderboard → next question
- Host can kick players from the lobby
- Host can close a game that has not started (**My quizzes** in the lobby): the game is deleted, so the quiz stays editable
- **Remote Display** — open `/display` on a projector, enter the game PIN, and it mirrors the host screen (lobby, questions, results, leaderboard) in read-only mode; multiple displays supported simultaneously
- **Team mode** — in the lobby the host can split the players into 2–6 teams (and reshuffle them). Everyone still answers on their own phone; a team's score is the average of its members' scores, so team size does not matter. Players are dealt evenly as they join and can switch team on their phone until the game starts, unless the host locks the teams. The host can always move a player to another team (drag them, or click their name) and rename the teams (click a team's name). The big screen shows a team leaderboard next to the players' one and the winning team at the end; phones show the team and its place; game history keeps the team results
- **Emoji reactions** — players tap one of six emoji on their phone and it floats up the big screen (host and remote displays) with their nickname. Available in the lobby and between questions, switched off while a question is being answered; rate-limited per player and per game
- **Share QR code on final results** — automatically generated QR code on both host and display screens links to detailed game results so players can scan and review their performance

### Scoring System
- **Base points**: 1000 per correct answer (scaled by correctness ratio for partial credit)
- **Time bonus**: up to 500 points for fast answers
- **Streak multiplier**: increases by 0.1x for each consecutive fully correct answer (max 2x)
- Incorrect answers, partial answers, or not answering in time all reset streak to 0
- **Multi Select partial credit**: `(correct selected - incorrect selected) / total correct` (min 0)
- **Ordering partial credit**: `items in correct position / total items`
- **Number Guess scoring**:
  - Linear scoring based on distance: `base_points * (1 - distance / tolerance)`
  - **Exact answer bonus**: +50% base points (e.g. 1000 base → 1500 total)
  - **No time bonus** — time is measured but does not affect score
  - **Streak**: continues if answer is within tolerance, resets if outside; streak multiplier is not applied to score
  - At or beyond tolerance boundary → 0 points
- Individual score breakdown after each question

### Admin Panel
- First registered user is automatically promoted to **superadmin**
- **Role-based access control** with three roles: `user`, `admin`, `superadmin`
- Admin dashboard with platform statistics (total users, quizzes, games, activity)
- User management: activate/deactivate accounts, reset passwords, change emails
- Superadmins can assign roles and delete users
- Accessible via "Admin" link in the header (admin/superadmin only)

### Game History & Statistics
- **Per-quiz history** — list of all finished games with player counts and timestamps
- **Game detail view** — final leaderboard, per-player stats (correct answers, avg response time)
- **Question-level analytics** — answer distribution chart for each question
- **Ranking progression** — line chart showing how player positions evolved question by question
- **Shareable results** — generate a public link so participants can review their game without logging in
- "History" button on each quiz card, "View Details" button on final results screen

### Sound Effects
- Synthesized in-browser via Web Audio API — no audio files needed
- **Player interactions**: click on answer select, submit confirmation
- **Result feedback**: correct, incorrect, partial correct sounds
- **Countdown**: tick sounds for last 5 seconds, urgent ticks for last 3
- **Game flow**: game start, question reveal, time's up, game end
- **Scoring**: score pop, streak, leaderboard entrance
- **Finale**: podium sounds (gold/silver/bronze), confetti
- **Lobby**: player join notification
- Global mute/unmute toggle (persisted in localStorage)

### Reconnection
- Players and hosts can reconnect after page refresh or network drop
- JWT-based session recovery
- Automatic state sync on reconnect

### Quiz Export / Import

Export any quiz from the dashboard as a `.quiz.txt` file and import it back (or share it with others). The format is plain text, editable in any text editor:

```
# World Geography
> Test your knowledge of world capitals and landmarks

## What is the capital of France?
>> It's known as the City of Light
image: images/paris.jpg
hint: The Eiffel Tower stands here
hint-image: images/eiffel.jpg
hint-after: 10
type: multiple-choice
* Paris
- London
- Berlin
- Madrid

## The Great Wall is in China
type: true-false
* True
- False

## Rank planets by distance from the Sun
type: ordering
time: 30
points: 2000
1. Mercury
2. Venus
3. Earth
4. Mars

## Select all prime numbers
type: multi-select
requireAll: true
* 2
* 3
- 4
* 5
- 6

## How many bones does an adult human have?
>> Closer guess = more points
type: number-guess
time: 30
answer: 206
tolerance: 50
```

#### Images

A question can have up to four images, one `image:` line each. A line holds either an `http(s)` URL or a path to a file next to the text file. During the game the images are shown as a collage whose layout depends on their number and orientation; they are cropped around their centre to fit. To import a quiz with image files, zip the text file together with its images and import the `.zip`:

```
my-quiz.zip
├── my-quiz.quiz.txt
└── images/
    ├── paris.jpg
    └── wall.png
```

- An answer can be a picture: write it as `![caption](images/file.jpg)` (the caption may be empty: `![](images/file.jpg)`; a URL works too), e.g. `* ![](images/paris.jpg)`. Either all answers of a question are pictures or none; true/false questions cannot have them.
- A question can also have a hint that appears partway through: `hint:` (text), `hint-image:` (one line per image) and `hint-after:` (seconds; default is half of the time limit). Hint images are added to the collage when the hint appears and count towards the limit of four images.
- The archive must contain exactly one `.txt` file; image paths are relative to it (a wrapping top-level folder is fine).
- Images must be PNG, JPEG, GIF, WebP or HEIC/HEIF (iPhone photos; converted to WebP/JPEG in the browser). Large photos are scaled down (longest side 1600 px) in the browser before upload.
- The archive is unpacked in the browser and images are uploaded one at a time, so the archive size is not limited by the server's request size limit.
- Exporting a quiz with uploaded images produces the same `.zip` layout; quizzes without uploaded images still export as a plain `.quiz.txt`.


Format rules:
- `# Title` and optional `> Description` at the top
- `## Question text` starts each question
- `>> Hint text` optional description/hint shown to players
- `type:` is required (`multiple-choice`, `true-false`, `multi-select`, `ordering`, `number-guess`)
- `time:` and `points:` are optional (defaults: 20s, 1000pts)
- `* answer` = correct, `- answer` = wrong, `1. answer` = ordering position
- `answer:` and `tolerance:` are used for `number-guess` (no `*`/`-` answer lines)

## Game Flow

```
Lobby → Get Ready (3s) → Question (timer) → Time's Up (1.5s)
  → Answers (3s) → Results (5s) → Leaderboard (5s) → Next Question...
  → Final Results (after last question)
```

All transitions are automatic with status guards - host can also advance manually via on-screen controls.

## Quick Start

```bash
docker compose up -d --build
```

Open `http://localhost` (app) and `http://localhost:8025` (MailPit email UI).

See [Development Guide](docs/DEVELOPMENT.md) for local setup, environment variables, and test credentials.

### Non-root deployment (base path)

To deploy the app under a sub-path (e.g. `/quizbonk`):

```bash
docker compose -f docker-compose.yml -f docker-compose.basepath.yml up -d --build
```

Set `BASE_PATH` in `docker-compose.basepath.yml` (default: `/quizbonk`). Both client and server adapt automatically via environment variables (`VITE_BASE_PATH` for client, `BASE_PATH` for server).

## Docs

- [Tech Stack & Architecture](docs/TECH_STACK.md) — technologies, database, project structure
- [Development Guide](docs/DEVELOPMENT.md) — local setup, Docker, environment variables

## TODO

- [x] Image upload for questions (up to four per question, optimised in the browser, HEIC/HEIF supported)
- [x] Timed hints (text and/or images) per question
- [x] Picture answers
- [x] Quiz preview without starting a game
- [x] Sound effects (Web Audio API synthesized)
- [x] Number guess question type (numeric input with tolerance-based scoring)
- [ ] Open-ended question type (free text)
- [x] Team mode (everyone on their own phone, team score = average of its members)
- [x] Quiz import/export (`.quiz.txt` plain-text format, `.zip` with images)
- [x] Quiz duplication
- [x] Post-game statistics and analytics for host
- [x] Admin panel with user/role management
- [ ] Password reset / forgot password (self-service)
- [ ] Rate limiting on API endpoints
- [ ] Unit and integration tests
- [x] Docker setup for deployment
- [x] Email verification at registration
- [x] PostgreSQL support (dual SQLite/PostgreSQL via Kysely)
- [ ] Production build and deployment guide
- [ ] Configurable auto-advance timing per quiz
- [ ] Player avatars / custom colors
- [x] Remote display screen for projectors (`/display`)
- [x] Emoji reactions from players on the big screen (instead of a lobby chat)
