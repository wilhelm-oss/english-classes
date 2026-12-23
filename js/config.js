// Settings for the site. The Firebase values below are public by design;
// access is controlled by firestore.rules.
export const TEACHER_EMAIL = 'wilhelmosabutey2023@gmail.com';

export const firebaseConfig = {
  apiKey: 'AIzaSyDXWgZtpRUB_cYYKpHdaeopL_rdUR-79EQ',
  authDomain: 'online-english-lessons-e927d.firebaseapp.com',
  projectId: 'online-english-lessons-e927d',
  appId: '1:4551810180:web:5a218ae3a57d9e7c0576d1',
};

// AI advice: Google's free Gemini service. Set on to false to switch it off for everybody.
export const AI = { on: true, models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'], siteKey: '6Lc58k4uAAAAAHHj6pdB-_9DjbsQPsD57JjmdR1f' };
