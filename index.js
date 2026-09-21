import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';
import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures the Expo runtime environment is set up correctly before the app loads.
registerRootComponent(App);
