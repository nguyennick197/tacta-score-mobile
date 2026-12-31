export const SUPPORT_EMAIL = 'hello@chopthemoon.com';

/**
 * The privacy policy, shown in the app. After a change, run `npm run privacy`
 * to update the web page as well, and publish that page again.
 */
export const PRIVACY = {
  updated: 'December 30, 2026',
  summary:
    'Sore Winner keeps your games on your device. It has no accounts, no ads and no tracking, and it does not send us your photos, names or scores.',
  sections: [
    {
      title: 'What the app stores',
      text: [
        'The app saves the games you score: player names, points, dates, the name of the game and, for photo scoring, the photo and the dots and cards found in it. Photos are analyzed on your device.',
        'This is stored on your device. If you back up your device, for example with iCloud, your games may be part of that backup, which is handled by Apple or the backup service you use.',
      ],
    },
    {
      title: 'What the app asks to use',
      text: [
        'Camera: to photograph a board when you choose Take photo.',
        'Photos: to open the photo you pick, and to save a results picture if you choose to.',
        'Motion sensor: to show whether the phone is level while you take a photo. These readings are not saved.',
      ],
    },
    {
      title: 'When something leaves your device',
      text: [
        'Only when you share it. A results picture shows the player names, the scores, the date and the name of the game. A wrong-score report contains the photo and the corrected score, but no player names. You choose where each one goes, and the app or service you pick handles it under its own privacy policy.',
        'If you email us, we receive your email address and whatever you send. We use it only to answer you and to improve scoring, and we do not sell it or share it for advertising. You can ask us to delete it at any time.',
        'If you have chosen to share analytics with app developers in your device settings, Apple may send us crash reports and usage statistics that do not identify you.',
      ],
    },
    {
      title: 'Deleting your data',
      text: [
        'Delete a game under Past games to remove it from the app. Temporary copies of photos and shared files can stay in the app’s private storage until your device clears them. Deleting the app removes everything it has stored on your device, but not backups or files you have shared.',
      ],
    },
    {
      title: 'Children',
      text: ['The app can be used by all ages. We do not knowingly collect personal information from children.'],
    },
    {
      title: 'Changes and contact',
      text: [
        'If this policy changes, we will update this page and the date at the top.',
        `Questions, or need help with the app? Write to ${SUPPORT_EMAIL}.`,
      ],
    },
  ],
};
