# Changes Since PROJECT_CONTEXT

This file lists the code and configuration changes made after `PROJECT_CONTEXT.md` was created.

## 1. Recommendation Feature Additions

### Backend schema changes

Updated [backend/src/models/user.model.js](/d:/New%20folder/nexcall-video-calling/backend/src/models/user.model.js) to add:

- `learningLanguage`
- `interests`

The `interests` field includes validation to limit users to at most 10 interests.

### Backend onboarding changes

Updated [backend/src/controllers/auth.controller.js](/d:/New%20folder/nexcall-video-calling/backend/src/controllers/auth.controller.js) so onboarding now:

- accepts `learningLanguage`
- accepts `interests`
- accepts `profilePic`
- validates that `interests` is an array
- validates that at most 10 interests are submitted
- saves the new fields to the user profile

### Recommendation endpoint changes

Updated [backend/src/controllers/user.controller.js](/d:/New%20folder/nexcall-video-calling/backend/src/controllers/user.controller.js) to:

- call an ML recommendation service
- send current user interests plus candidate interests to that service
- receive ranked candidates
- attach `matchScore`
- attach `sharedInterests`
- fall back to the unranked candidate list if the ML service is unavailable

### Backend environment changes

Updated [backend/.env](/d:/New%20folder/nexcall-video-calling/backend/.env) to add:

- `ML_SERVICE_URL=http://localhost:8000`

## 2. Frontend Changes

### Onboarding page updates

Updated [frontend/src/Pages/OnboardingPage.jsx](/d:/New%20folder/nexcall-video-calling/frontend/src/Pages/OnboardingPage.jsx) to:

- fix the missing `CameraIcon` import
- add a "Language you're learning" dropdown
- add an interests/skills tag picker
- initialize form state with `learningLanguage` and `interests`
- submit the new onboarding fields to the backend
- improve onboarding error fallback messaging

### Home page recommendation UI updates

Updated [frontend/src/Pages/HomePage.jsx](/d:/New%20folder/nexcall-video-calling/frontend/src/Pages/HomePage.jsx) to:

- show a match percentage badge
- show a learning-language badge
- show shared-interest badges
- invalidate both `outgoingFriendReqs` and `users` after sending a request
- correctly reset local outgoing-request state when the outgoing request list becomes empty

## 3. New ML Service

Added a new root folder: [ml-service](/d:/New%20folder/nexcall-video-calling/ml-service)

Created:

- [ml-service/app.py](/d:/New%20folder/nexcall-video-calling/ml-service/app.py)
- [ml-service/requirements.txt](/d:/New%20folder/nexcall-video-calling/ml-service/requirements.txt)
- [ml-service/Procfile](/d:/New%20folder/nexcall-video-calling/ml-service/Procfile)

The ML service:

- uses Flask
- exposes `/health`
- exposes `/recommend`
- computes similarity using TF-IDF + cosine similarity
- returns ranked candidates with `score` and `sharedInterests`

## 4. Bug Fixes Applied After Review

### Empty-interest false match bug

Updated [ml-service/app.py](/d:/New%20folder/nexcall-video-calling/ml-service/app.py) so users with no interests are no longer converted to a shared `"general"` token. This prevents misleadingly high match scores for empty profiles.

### ML service timeout protection

Updated [backend/src/controllers/user.controller.js](/d:/New%20folder/nexcall-video-calling/backend/src/controllers/user.controller.js) to:

- add `ML_REQUEST_TIMEOUT_MS`
- abort slow ML requests using `AbortController`
- fall back cleanly when the service is slow or unreachable

### Outgoing request recommendation bug

Updated [backend/src/controllers/user.controller.js](/d:/New%20folder/nexcall-video-calling/backend/src/controllers/user.controller.js) so users with outgoing pending requests are excluded from the recommendation candidate pool.

### Recommendation card refresh bug

Updated [frontend/src/Pages/HomePage.jsx](/d:/New%20folder/nexcall-video-calling/frontend/src/Pages/HomePage.jsx) so recommendation cards refresh immediately after a request is sent.

### Friend request validation bug

Updated [backend/src/controllers/user.controller.js](/d:/New%20folder/nexcall-video-calling/backend/src/controllers/user.controller.js) to fix `ObjectId` vs string comparison issues in `sendRequest`.

This corrected:

- self-request detection
- already-friends detection
- missing sender handling

## 5. Verification Performed

The following checks were run after these changes:

- backend JS syntax checks
- frontend production build

Results:

- backend syntax checks passed
- frontend build passed

Python service execution could not be tested in this environment because Python is not installed here.

## 6. Notes

- Existing local changes in `backend/package-lock.json` and `frontend/package-lock.json` were left alone.
- `PROJECT_CONTEXT.md` remains as the architecture/reference document.
- This file is intended to act as a concise change log for work completed after `PROJECT_CONTEXT.md`.
