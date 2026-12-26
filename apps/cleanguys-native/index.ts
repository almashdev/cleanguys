import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import { startVoice } from '@almash/kit/native-app/Speak';
import App from './App';
import { apiBase, apiBuild, voiceToken } from './src/session';
import { glance } from './src/glance';

// an error never closes the app: it goes to the site's own error list
startErrorReports({ url: 'https://cleanguys.ca/api/client-error', version: Constants.expoConfig?.version ?? '0' });
// "Speak instead of typing" for a person who is signed in (REQ-112)
startVoice({ base: apiBase, name: 'CleanGuys', getToken: voiceToken, headers: () => ({ 'x-cleanguys-build': String(apiBuild) }) });
// an alert that arrives while the app is closed also renews the widget and the card
setBackgroundMessageHandler(getMessaging(), () => glance.run(true));
registerRootComponent(App);
