Cricket Scoring App — First Round Technical Assessment
A mini real-time cricket scoreboard built with NestJS (TypeScript), MongoDB, Redis, Socket.IO on the backend and React + Next.js on the frontend.
It supports starting matches (auto-increment 4-digit match IDs), ball-by-ball commentary, retrieving match details and delivering commentary updates in real time to connected clients.

Table of contents
Features

Tech stack

Architecture & design decisions

Data model

API Endpoints

Realtime behavior (Socket.IO + Redis)

Frontend (Next.js)

Environment variables

Run locally (dev)

Docker (optional)

Sample requests

Testing & validation

Extensibility & notes

License

Features
Create / start a match with a 4-digit auto-increment match ID.

Add ball-by-ball commentary (over, ball, event type, text).

Fetch match details with the full commentary history.

Real-time broadcasting of commentary to clients via Socket.IO (pub/sub backed by Redis).

Reusable auto-increment counter implemented in MongoDB (keeps counters in a separate collection).

Tech stack
Backend: NestJS (TypeScript)

Database: MongoDB (matches, commentary, counters)

Cache / PubSub: Redis

Real-time: Socket.IO (Redis adapter for scaling)

Frontend: Next.js + React

Styling: plain CSS / inline styles (per constraints)

Architecture & design decisions
Match ID: 4-digit auto-increment integer (0001 → 9999) produced by a generic counter collection in MongoDB (counters). This avoids collisions and makes IDs human-friendly. Backend also stores _id (ObjectId) for internal use.

Commentary model: Stored as a subdocument array inside the match document for fast retrieval of match + commentary together. Alternatively could be a separate collection if commentary volume becomes very large.

Realtime: Socket.IO sends updates to all clients listening for a match:<matchId> channel. Redis is used as adapter pub/sub so multiple backend instances remain synchronized.

Separation: Clear API responsibilities; frontend subscribes to real-time updates and fetches match list / details via REST.

Data model
Example Mongoose-style schemas (conceptual):

ts
Copy
Edit
// Counter (for auto-increment)
interface Counter {
  _id: string;        // e.g., "matchId"
  seq: number;        // current integer sequence
}

// Match
interface Match {
  _id: ObjectId;
  matchId: string;    // 4-digit string, e.g., "0001"
  teams: {
    home: string;
    away: string;
  };
  format?: string;    // e.g., "T20", "ODI"
  status: 'ongoing' | 'completed' | 'scheduled';
  startedAt?: Date;
  commentary: Commentary[];
  createdAt: Date;
  updatedAt: Date;
}

// Commentary
interface Commentary {
  over: number;       // e.g., 12
  ball: number;       // e.g., 3 (12.3)
  eventType: string;  // 'run', 'wicket', 'wide', 'no-ball', ...
  runs?: number;      // optional runs value
  text?: string;      // free text
  createdAt: Date;
}
Counter generation logic (pseudo):

Use findOneAndUpdate({ _id: 'matchId' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' })

Format seq into 4-digit zero-padded string: ('0000' + seq).slice(-4)

If seq > 9999 handle wrap/overflow (policy: either error or continue to 5 digits — typically error and ask for reset; choose to error and notify).

API Endpoints
Start a match
bash
Copy
Edit
POST /matches/start
Content-Type: application/json
Body:
{
  "teams": { "home": "India", "away": "Australia" },
  "format": "T20"
}
Response:

json
Copy
Edit
{
  "matchId": "0001",
  "_id": "60e...abc",
  "teams": { "home": "India", "away": "Australia" },
  "format": "T20",
  "status": "ongoing",
  "commentary": []
}
Add commentary
bash
Copy
Edit
POST /matches/:matchId/commentary
Content-Type: application/json
Body:
{
  "over": 12,
  "ball": 3,
  "eventType": "run",
  "runs": 4,
  "text": "Driven past cover for four"
}
Response: the created commentary item + updated match snippet.

On success the server emits a Socket.IO event to match:<matchId> with the new commentary payload.

Get match details
sql
Copy
Edit
GET /matches/:matchId
Response: match object including commentary array.

List ongoing matches
sql
Copy
Edit
GET /matches
Response: array of matches (minimal fields: matchId, teams, status, startedAt).

Realtime behavior (Socket.IO + Redis)
Clients connect to Socket.IO server.

Clients subscribe to a namespace/room: socket.join('match:<matchId>') or listen for events named match:<matchId>.

When new commentary is created, backend:

Persists commentary to MongoDB.

Publishes an update via Socket.IO: io.to('match:<matchId>').emit('commentary:new', commentary).

If you run multiple Node instances, use socket.io-redis (the Redis adapter) so emitted events are broadcast across instances via Redis pub/sub.

Event names:

commentary:new — payload is the commentary object

match:updated — optional, for status changes / score summary

Frontend (Next.js)
Pages:

/ — shows list of ongoing matches (GET /matches).

/matches/[matchId] — match detail + live commentary stream.

On the match page:

On load, fetch GET /matches/:matchId to get existing commentary.

Connect Socket.IO and subscribe to commentary:new for that match; append incoming commentary to the UI instantly.

Styling: plain CSS modules or inline styles (no external UI libraries per constraints).

Environment variables
ini
Copy
Edit
# Backend
PORT=3001
MONGO_URI=mongodb://localhost:27017/cricket_app
REDIS_URL=redis://localhost:6379
JWT_SECRET=optional_for_future
SOCKET_IO_PATH=/socket.io

# Frontend
NEXT_PUBLIC_API_BASE=http://localhost:3001
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001
Run locally (dev)
Prerequisites
Node >= 16

npm or yarn

MongoDB running locally (or provide MONGO_URI)

Redis running locally

Backend
cd backend

cp .env.example .env and adjust variables

npm install

npm run start:dev (NestJS dev server)

Frontend
cd frontend

cp .env.local.example .env.local and set NEXT_PUBLIC_API_BASE and NEXT_PUBLIC_SOCKET_URL

npm install

npm run dev (Next.js dev server)

Open frontend in browser (default http://localhost:3000).

Docker (optional)
A minimal docker-compose.yml to run MongoDB + Redis can be:

yaml
Copy
Edit
version: "3.8"
services:
  mongo:
    image: mongo:6
    ports: ["27017:27017"]
    volumes:
      - mongo-data:/data/db

  redis:
    image: redis:7
    ports: ["6379:6379"]

volumes:
  mongo-data:
Start with docker compose up -d.

Sample requests
Start match:

bash
Copy
Edit
curl -X POST http://localhost:3001/matches/start \
 -H "Content-Type: application/json" \
 -d '{"teams":{"home":"India","away":"Australia"},"format":"T20"}'
Add commentary:

bash
Copy
Edit
curl -X POST http://localhost:3001/matches/0001/commentary \
 -H "Content-Type: application/json" \
 -d '{"over":12,"ball":3,"eventType":"run","runs":4,"text":"Driven past cover for four"}'
Get match:

bash
Copy
Edit
curl http://localhost:3001/matches/0001
Testing & validation
Validate incoming payloads using DTOs and class-validator in NestJS (e.g., @IsInt(), @IsIn([...]), @IsString()).

Unit tests: test counter increment logic, commentary creation flow, and Socket.IO emission integration (mock io).

Integration tests: spin up a test MongoDB (or in-memory MongoDB) and Redis to verify end-to-end persistence + pub/sub.

Extensibility & operational notes
Scaling: Socket.IO Redis adapter allows horizontal scaling of backend instances.

Commentary storage: If commentary grows large, move commentary into a separate collection with a matchId index and paginate on the frontend.

Overflow of 4-digit counter: Decide reset strategy — either stop creating new matches at 9999 (and require manual reset) or expand to 5+ digits. Current implementation returns an error if sequence exceeds 9999.

Authentication & authorization: Add JWT-based auth for endpoints that mutate state (start match, add commentary).

Rate limiting: Add rate limiting on commentary endpoint to avoid spamming.

Resilience: Wrap Redis / Mongo calls with retries and proper error logging.

Folder structure (suggested)
bash
Copy
Edit
/backend
  /src
    /modules
      /matches
        matches.controller.ts
        matches.service.ts
        matches.module.ts
        dto/
        schemas/
    /common
      counter.service.ts   // reusable mongo counter logic
    main.ts
  package.json
/frontend
  /pages
    index.tsx
    matches/[matchId].tsx
  /components
  package.json
Implementation notes for reviewers
The counter is a reusable service — any future resources needing auto-increment can use the same CounterService.

Both _id (ObjectId) and matchId (human-friendly 4-digit) are stored — _id for DB relations, matchId for user-facing references.

Socket events are kept lightweight — only emit the new commentary item (clients append to existing list). If you want a full scoreboard summary emit match:updated.

Troubleshooting
If Socket.IO client fails to connect: check NEXT_PUBLIC_SOCKET_URL and CORS/socket path settings in NestJS bootstrap.

If counters not incrementing: ensure Mongo user has write permissions and findOneAndUpdate is permitted.

If events are not broadcast across instances: ensure Redis adapter is configured and REDIS_URL is correct.

License
MIT

If you want, I can also:

Generate example NestJS controller/service/DTO source snippets for each API route.

Provide the exact Mongo findOneAndUpdate code sample used to generate the 4-digit match ID.

Create a minimal Next.js match page that connects to Socket.IO and appends live commentary.

Which one would you like next?
