import { mount } from "svelte";
import "./demo.css";
import DemoPage from "./DemoPage.svelte";
import { applyScheme, storedScheme } from "./scheme.ts";

applyScheme(storedScheme());
mount(DemoPage, { target: document.body });
