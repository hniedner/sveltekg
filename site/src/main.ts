import { mount } from "svelte";
import "@coding_doc/sveltekg/styles.css";
import "./site.css";
import App from "./App.svelte";

mount(App, { target: document.body });
