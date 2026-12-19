// Firebase web app settings. These identify the project; they are not secrets.
// Access is controlled by the Firestore security rules (firestore.rules).
// Empty apiKey = demo mode (data kept in the browser only).
export const FIREBASE = {
  apiKey: "AIzaSyBpQuDMJF8JslF_gfw0kJRHeKTnaPZVyA4",
  authDomain: "lao-holland-livestream.firebaseapp.com",
  projectId: "lao-holland-livestream",
  appId: "1:466126042709:web:be4c41fb562e02fa5cc6dc",
  messagingSenderId: "466126042709",
};
// Sign-in buttons to show. Facebook is enabled in Firebase, but until the Meta app is
// published it appears only with ?fb in the address (for Meta's reviewers and testing).
// After publishing, change this to ["facebook", "google"].
const FB_PREVIEW = new URLSearchParams(location.search).has("fb");
export const PROVIDERS = FB_PREVIEW ? ["google", "facebook"] : ["google"];
