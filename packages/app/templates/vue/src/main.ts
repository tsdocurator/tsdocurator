import { createApp } from 'vue';

import App from './App.vue';
import './style.css';
import { docs } from './tsdocurator/generated/client.js';

createApp(App).mount('#app');
docs.start();
