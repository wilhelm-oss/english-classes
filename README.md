# Wilhelm Online English Classes

The assignment site for Wilhelm's learners. GitHub Pages hosts it. Firebase keeps the accounts, answers and results.

- `js/config.js` holds the Firebase web settings and the teacher email.
- `firestore.rules` holds the access rules. After a change here, publish them again in Firebase > Firestore > Rules.
- To use another teacher email, change it in both files.
- Learners’ speech is marked on their own device by `js/voice-worker.js`. No AI service receives voices or answers.
- `js/google.js` fills the teacher’s Google Sheet, sends the final report from Gmail and deletes the sign-in.
- Never upload the lessons file here. It contains the answers. Load it on the site under Lessons.
