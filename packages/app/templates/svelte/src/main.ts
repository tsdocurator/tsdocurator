import { mount } from 'svelte';

import App from './App.svelte';
import './style.css';
import { docs } from './tsdocurator/generated/client.js';

mount(App, { target: document.querySelector('#app')! });
docs.start();
