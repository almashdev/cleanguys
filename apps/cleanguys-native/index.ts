import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { startErrorReports } from '@almash/kit/native-app/problem';
import App from './App';

// an error never closes the app: it goes to the site's own error list
startErrorReports({ url: 'https://cleanguys.ca/api/client-error', version: Constants.expoConfig?.version ?? '0' });
registerRootComponent(App);
