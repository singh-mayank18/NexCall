# PROJECT_CONTEXT

## 1. Project Overview

**Project name:** NexCall

**Project type:** Full-stack MERN-style monorepo for social connection, one-to-one chat, and video calling.

**Core idea:** Users sign up, verify email with OTP, complete onboarding, discover other users, send friend requests, accept requests, chat in real time, and start video calls.

**Main product theme:** The UI and copy position the app as a language-learning and global friendship platform. The recommendation/discovery section is framed as "Meet New Learners" rather than a generic social feed.

**Repository layout:**

```text
nexcall-video-calling/
|-- backend/
|-- frontend/
|-- README.md
|-- package.json
|-- package-lock.json
|-- LICENSE
`-- PROJECT_CONTEXT.md
```

This repo keeps the frontend and backend in one place and uses the root `package.json` mostly as an orchestration layer.

## 2. High-Level Feature Set

The project currently supports:

- JWT-based authentication using cookies
- Email OTP verification during signup
- MongoDB persistence through Mongoose
- User onboarding with profile metadata
- Friend discovery and friend request workflow
- Friend list display
- Real-time direct messaging using Stream Chat
- Video calling using Stream Video
- Theme switching with Zustand + DaisyUI themes
- Static Terms and Privacy pages

## 3. Tech Stack

### Backend

- Node.js
- Express
- MongoDB
- Mongoose
- JWT (`jsonwebtoken`)
- Cookie parsing via `cookie-parser`
- CORS
- `bcrypt` / `bcryptjs`
- Stream Chat server SDK
- Brevo email API

### Frontend

- React 18
- Vite
- React Router
- TanStack React Query
- Axios
- Zustand
- Tailwind CSS
- DaisyUI
- Lucide React icons
- Stream Chat React SDK
- Stream Video React SDK
- React Hot Toast

## 4. Root-Level Files

### `package.json`

Root scripts:

- `build`: installs backend and frontend dependencies, then builds the frontend
- `start`: starts the backend production server

This means deployment is backend-led: the backend serves the frontend build in production.

### `README.md`

Contains:

- project summary
- feature list
- basic install steps
- expected environment variables

### `.gitignore`

Ignores:

- logs
- `node_modules`
- `dist`
- common editor artifacts
- `.env`

### `LICENSE`

MIT license.

## 5. Backend Architecture

Backend source lives in `backend/src`.

### 5.1 Entry Point

**File:** `backend/src/server.js`

Responsibilities:

- loads environment variables with `dotenv`
- creates Express app
- enables CORS for `http://localhost:5173`
- enables JSON and URL-encoded parsing
- enables cookie parsing
- mounts route modules
- serves `frontend/dist` in production
- connects to MongoDB after server starts

Mounted route groups:

- `/api/auth`
- `/api/users`
- `/api/chat`

Production behavior:

- serves static files from frontend build
- falls back to `frontend/dist/index.html` for unmatched routes

### 5.2 Database Layer

**File:** `backend/src/lib/db.js`

Responsibilities:

- connects to MongoDB using `MONGODB_URI`
- logs success/failure
- exits process on connection failure

### 5.3 Stream Integration

**File:** `backend/src/lib/stream.js`

Responsibilities:

- initializes Stream Chat client using:
  - `STREAM_API_KEY`
  - `STREAM_API_SECRET`
- exits process if these values are missing
- exposes helper functions:
  - `upsertStreamUser(userData)`
  - `streamToken(userId)`

Current use:

- create/update Stream user after verified signup
- create/update Stream user after onboarding
- generate Stream auth token for chat/video pages

### 5.4 Brevo Integration

**File:** `backend/src/lib/brevo.js`

Responsibilities:

- prepares and sends signup OTP emails using Brevo SMTP API
- validates presence of Brevo config
- escapes HTML used in email template

Required env vars:

- `BREVO_API_KEY`
- `BREVO_SENDER_EMAIL`
- optional `BREVO_SENDER_NAME`

## 6. Backend Models

### 6.1 User Model

**File:** `backend/src/models/user.model.js`

Fields:

- `fullName`
- `password`
- `email`
- `bio`
- `profilePic`
- `nativeLanguage`
- `isOnboarded`
- `location`
- `friends` array of `User` references

Important behavior:

- uses a Mongoose `pre("save")` hook to hash passwords
- skips hashing when the password already looks bcrypt-hashed
- this supports the OTP signup flow where a hashed password is stored before the final `User` document is created

Current limitations of the user schema:

- no `learningLanguage` or `learningLanguages`
- no interests/tags
- no time zone
- no activity tracking
- no recommendation feature storage

### 6.2 Friend Request Model

**File:** `backend/src/models/FriendRequests.model.js`

Fields:

- `sender`
- `recipient`
- `status`

Allowed statuses:

- `pending`
- `accepted`

Current limitation:

- no explicit rejection/dismissal state

### 6.3 Signup OTP Model

**File:** `backend/src/models/signupOtp.model.js`

Fields:

- `fullName`
- `email`
- `passwordHash`
- `otpHash`
- `otpExpiresAt`
- `verificationAttempts`

Important behavior:

- `otpExpiresAt` is indexed with `expires: 0`, so MongoDB TTL removes expired pending signup documents
- stores hashed OTP instead of plain OTP

## 7. Backend Middleware

### `backend/src/middleware/auth.middleware.js`

Responsibilities:

- reads JWT token from cookie
- verifies token with `JWT_SECRET`
- loads user from MongoDB
- attaches user object to `req.user`
- blocks unauthorized access

Protected route behavior is cookie-based, not bearer-token based.

## 8. Backend Controllers

### 8.1 Auth Controller

**File:** `backend/src/controllers/auth.controller.js`

Main functions:

- `signup`
- `verifySignupOtp`
- `login`
- `logout`
- `onboard`

#### Signup flow

1. Normalize email.
2. Validate `fullName`, `email`, and `password`.
3. Reject if user already exists.
4. Generate 6-digit OTP.
5. Hash password.
6. Hash OTP.
7. Upsert pending signup in `SignupOtp`.
8. Send OTP email via Brevo.

#### OTP verification flow

1. Load pending signup by email.
2. Reject expired or missing requests.
3. Reject if max attempts exceeded.
4. Compare hashed OTP.
5. Create real `User`.
6. Delete pending signup doc.
7. Upsert Stream user.
8. Set auth cookie.

#### Login flow

1. Normalize email.
2. Validate presence of credentials.
3. Find user by email.
4. Compare password with bcrypt.
5. Set auth cookie.

#### Logout flow

- clears `token` cookie

#### Onboarding flow

Required fields:

- `fullName`
- `bio`
- `location`
- `nativeLanguage`

On success:

- updates user profile
- sets `isOnboarded` to `true`
- upserts Stream user again

### 8.2 User Controller

**File:** `backend/src/controllers/user.controller.js`

Main functions:

- `getRecommendedUsers`
- `getFriends`
- `sendRequest`
- `acceptRequest`
- `getFriendRequests`
- `getOutgoingFriendRequests`

#### Current recommendation logic

This is the existing recommendation system, but it is rule-based, not ML-based.

It returns users who are:

- not the current user
- not already in current user's friend list
- already onboarded
- not users who already sent a pending request to the current user

It does **not** currently rank by language compatibility, bio similarity, location affinity, activity, or social graph strength.

#### Friends retrieval

- fetches `friends` from current user
- populates selected friend fields

#### Send request flow

- blocks self-requests
- ensures recipient exists
- prevents sending request if already friends
- prevents duplicate requests in either direction
- stores new pending request

#### Accept request flow

- loads friend request
- checks recipient authorization
- marks request as accepted
- adds both users to each other's `friends` arrays using `$addToSet`

#### Request listing

- incoming requests: pending requests where current user is recipient
- accepted requests: accepted requests where current user is sender
- outgoing requests: pending requests where current user is sender

### 8.3 Chat Controller

**File:** `backend/src/controllers/chat.controller.js`

Main function:

- `getStreamToken`

It generates a Stream token for the authenticated user so the frontend can connect to Stream Chat and Stream Video.

## 9. Backend Routes

### 9.1 Auth Routes

**File:** `backend/src/routes/auth.route.js`

Endpoints:

- `POST /api/auth/signup`
- `POST /api/auth/signup/verify`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `POST /api/auth/onboarding`
- `GET /api/auth/me`

### 9.2 User Routes

**File:** `backend/src/routes/user.route.js`

All routes in this file are protected with `router.use(protectRoute)`.

Endpoints:

- `GET /api/users`
- `GET /api/users/friends`
- `POST /api/users/send-friend-request/:userId`
- `PUT /api/users/friend-request/accept/:requestId`
- `GET /api/users/friend-requests`
- `GET /api/users/outgoing-friend-requests`

### 9.3 Chat Routes

**File:** `backend/src/routes/chat.route.js`

Endpoints:

- `GET /api/chat/token`

## 10. Frontend Architecture

Frontend source lives in `frontend/src`.

### 10.1 Entry Files

#### `frontend/src/main.jsx`

- mounts React app
- wraps app with:
  - `BrowserRouter`
  - `QueryClientProvider`
- imports Stream Chat default styles
- imports global CSS

#### `frontend/src/App.jsx`

Defines all app routes and auth/onboarding guards.

Route behavior:

- authenticated + onboarded users go to main app pages
- authenticated but not onboarded users are redirected to onboarding
- unauthenticated users are redirected to login/signup

Pages wired here:

- Home
- Login
- Signup
- Notifications
- Chat
- Call
- Onboarding
- Friends
- Terms
- Privacy
- Not Found

## 11. Frontend API Layer

### `frontend/src/lib/axios.js`

Creates Axios instance with credentials enabled.

Current base URL logic:

- development: `http://localhost:5001/api`
- production: `/api`

### `frontend/src/lib/api.js`

Central API wrapper functions:

- `signupMutate`
- `verifySignupOtpMutate`
- `login`
- `logout`
- `getAuthUser`
- `completeOnboarding`
- `getUserFriends`
- `getRecommendedUsers`
- `getOutgoingFriendReqs`
- `sendFriendRequest`
- `getFriendRequests`
- `acceptFriendRequest`
- `getStreamToken`

## 12. Frontend State and Hooks

### React Query usage

Used for:

- auth user
- friends
- recommended users
- outgoing requests
- incoming/accepted friend requests
- stream token

### Custom hooks

#### `frontend/src/hooks/useAuthUser.js`

- fetches current authenticated user
- returns `isLoading` and `authUser`

#### `frontend/src/hooks/useLogin.js`

- performs login mutation
- invalidates `authUser` query on success

#### `frontend/src/hooks/useLogout.js`

- performs logout mutation
- invalidates `authUser` query on success

#### `frontend/src/hooks/useSignUp.js`

- handles OTP request mutation
- handles OTP verification mutation
- surfaces pending/error/reset helpers
- invalidates `authUser` after successful verification

### Zustand store

#### `frontend/src/store/useThemeStore.js`

- stores current DaisyUI theme in `localStorage`
- exposes `theme` and `setTheme`

## 13. Frontend Pages

### 13.1 Login Page

**File:** `frontend/src/Pages/LoginPage.jsx`

Features:

- email/password login form
- error display
- link to signup
- branding panel on large screens
- footer included

### 13.2 Signup Page

**File:** `frontend/src/Pages/SignUpPage.jsx`

Features:

- two-step signup flow
- collects full name, email, password
- requires agreement to terms and privacy
- OTP verification step
- resend OTP
- edit details and retry

### 13.3 Onboarding Page

**File:** `frontend/src/Pages/OnboardingPage.jsx`

Collects:

- profile picture
- full name
- bio
- native language
- location

Features:

- random avatar generation
- validation before submission
- onboarding mutation

### 13.4 Home Page

**File:** `frontend/src/Pages/HomePage.jsx`

Main dashboard sections:

- "Your Friends"
- "Meet New Learners"

Uses:

- friends query
- recommended users query
- outgoing friend request query
- send friend request mutation

Recommendation cards display:

- avatar
- name
- location
- native language badge
- bio
- action button to send request

### 13.5 Friends Page

**File:** `frontend/src/Pages/FriendsPage.jsx`

- lists all current friends
- links to notifications
- reuses `FriendCard`

### 13.6 Notifications Page

**File:** `frontend/src/Pages/NotificationsPage.jsx`

Sections:

- incoming friend requests
- accepted friend request notifications

Supports:

- accepting pending requests
- invalidating relevant queries after acceptance

### 13.7 Chat Page

**File:** `frontend/src/Pages/ChatPage.jsx`

Behavior:

- fetches Stream token
- initializes Stream Chat client
- connects current user
- derives deterministic channel ID from two user IDs
- watches/opens a direct message channel
- renders message list/input/thread
- includes call button

Video call integration:

- button sends a message into chat containing the call URL

### 13.8 Call Page

**File:** `frontend/src/Pages/CallPage.jsx`

Behavior:

- fetches Stream token
- creates Stream Video client
- joins call by route param call ID
- renders speaker layout and call controls
- returns user to home after leaving call

### 13.9 Static Pages

Files:

- `frontend/src/Pages/TermsPage.jsx`
- `frontend/src/Pages/PrivacyPage.jsx`
- `frontend/src/Pages/NotFoundPage.jsx`

These provide legal or fallback UI.

## 14. Frontend Components

### `Layout.jsx`

- wrapper that combines `Navbar` and optional `Sidebar`

### `Navbar.jsx`

- notification shortcut
- theme selector
- current user avatar
- logout button
- brand shown on chat page

### `Sidebar.jsx`

- main app navigation
- current user profile summary
- visible on larger screens

### `FriendCard.jsx`

- reusable friend display card
- links to direct chat page
- includes language flag helper

### `CallButton.jsx`

- starts video call messaging workflow from chat page

### `ThemeSelector.jsx`

- dropdown for switching DaisyUI theme

### `PageLoader.jsx`

- full-page loading state

### `ChatLoader.jsx`

- loading state while chat initializes

### `NoFriendsFound.jsx`

- empty state for friend list

### `NoNotificationsFound.jsx`

- empty state for notifications page

### `Footer.jsx`

- fixed footer used on login page

## 15. Frontend Constants and Styling

### `frontend/src/constants/index.js`

Contains:

- DaisyUI theme metadata for selector UI
- language list used in onboarding
- language-to-flag map used in cards

### `frontend/src/index.css`

Contains:

- root height styling
- Stream Chat layout overrides
- chat container sizing
- chat list/message input styling

### `frontend/tailwind.config.js`

- enables Tailwind + DaisyUI
- registers many DaisyUI themes

### `frontend/postcss.config.js`

- Tailwind and Autoprefixer plugin config

### `frontend/eslint.config.js`

- JS + React Hooks linting
- React Refresh support
- custom unused variable rule

### `frontend/index.html`

Notable behavior:

- uses `rainbow.png` as favicon
- disables context menu, selection, drag, copy, and cut at the document level

## 16. User Journey Summary

### Account creation

1. User opens signup page.
2. User enters name, email, password.
3. Backend sends OTP email.
4. User enters OTP.
5. Backend creates account and logs user in.

### Onboarding

1. Newly created user is redirected to onboarding.
2. User fills profile metadata.
3. User becomes eligible for the main app and discovery section.

### Social discovery

1. Home page loads current friends.
2. Home page loads recommended users.
3. User sends friend request.
4. Recipient sees pending request in notifications.
5. Recipient accepts request.
6. Both users become friends.

### Communication

1. User opens friend chat.
2. Stream token is fetched.
3. Direct messaging channel is initialized.
4. User can send messages.
5. User can trigger a video call link from chat.
6. Both users can join the call page.

## 17. Current Recommendation System Status

The project already has a basic recommendation endpoint, but it is not ML-powered.

Current recommendation inputs:

- onboarded status
- not current user
- not already a friend
- not a user with a pending incoming request to current user

Missing recommendation intelligence:

- no ranking by shared language goals
- no bio/text similarity
- no mutual friend ranking
- no timezone matching
- no activity-based scoring
- no interaction feedback loop
- no embeddings
- no model training pipeline

## 18. Environment Variables

The repo expects the following environment variable names. Values are intentionally not documented here.

Backend:

- `PORT`
- `MONGODB_URI`
- `JWT_SECRET`
- `STREAM_API_KEY`
- `STREAM_API_SECRET`
- `BREVO_API_KEY`
- `BREVO_SENDER_EMAIL`
- `BREVO_SENDER_NAME`
- `SIGNUP_OTP_TTL_MINUTES`
- `SIGNUP_OTP_MAX_ATTEMPTS`

Frontend:

- `VITE_STREAM_API_KEY`

The local `.env` also contains `EMAIL_USER` and `EMAIL_PASS`, but the current code uses Brevo, not a direct SMTP login flow.

## 19. Assets

Public frontend assets:

- `frontend/public/rainbow.png`
- `frontend/public/vc.png`

Probable purpose:

- favicon / branding
- auth page illustration

## 20. Known Gaps, Inconsistencies, and Risks

These are important for anyone continuing work on this repo.

### Port mismatch

- backend server defaults to port `5000`
- frontend Axios development base URL points to `http://localhost:5001/api`
- README also documents `PORT=5000`

This likely causes API failures in development unless the backend is manually started on `5001`.

### Missing `learningLanguage` in schema

`user.controller.js` populates `learningLanguage` in friend request queries, but `user.model.js` does not define that field.

### Onboarding page missing icon import

`OnboardingPage.jsx` references `CameraIcon` in the JSX fallback UI, but it is not imported at the top of the file.

### Recommendation system is filter-only

Despite the UI language suggesting profile-based discovery, the current backend does not actually rank by profile similarity.

### Mixed password packages

The backend depends on both `bcrypt` and `bcryptjs`, but the code primarily uses `bcrypt`.

### Encoding artifacts

Some files display garbled characters in text/comments, which suggests encoding inconsistencies in parts of the repo.

### Hard-coded CORS origin

Backend CORS currently allows only `http://localhost:5173`.

### Static legal/privacy content is incomplete

`PrivacyPage.jsx` is placeholder-level and not production-ready.

## 21. Opportunities for Expansion

Natural next features for this codebase:

- richer onboarding fields
- real recommendation ranking
- AI/ML-based language partner suggestions
- friend request rejection/dismissal
- online presence
- unread message counts
- profile editing
- group chat/group calls
- moderation/reporting
- notification persistence
- analytics and interaction tracking

## 22. Practical Mental Model of the Project

This app is best understood as five layers working together:

1. **Identity layer**
   Signup, OTP verification, login, cookies, JWT, protected routes.

2. **Profile layer**
   Onboarding data stored in MongoDB and used for discovery.

3. **Social graph layer**
   Friend requests, acceptance flow, friend list.

4. **Realtime communication layer**
   Stream Chat and Stream Video for messaging and calling.

5. **Presentation layer**
   React pages, query-based data fetching, DaisyUI-themed components.

## 23. Suggested Use of This Document

Use this file when you need to:

- onboard a new developer quickly
- understand where to add features
- trace a user flow from frontend to backend
- identify where recommendation logic lives today
- see what data is already available versus what is missing

If this project evolves, this file should be updated whenever:

- a new model is added
- a new route/controller pair is introduced
- onboarding fields change
- recommendation logic changes
- deployment/runtime assumptions change
