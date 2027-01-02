import { hydrate, mount } from "svelte";
import "@coding_doc/sveltekg/styles.css";
import "./site.css";
import App from "./App.svelte";
import Boxes from "./Boxes.svelte";
import BoxesMet from "./BoxesMet.svelte";
import Changed from "./Changed.svelte";
import Chooser from "./Chooser.svelte";
import Chosen from "./Chosen.svelte";
import Content from "./Content.svelte";
import Controls from "./Controls.svelte";
import Dashes from "./Dashes.svelte";
import DashesRanks from "./DashesRanks.svelte";
import Fetched from "./Fetched.svelte";
import Focus from "./Focus.svelte";
import Gestures from "./Gestures.svelte";
import Gone from "./Gone.svelte";
import Interaction from "./Interaction.svelte";
import Keep from "./Keep.svelte";
import Keyboard from "./Keyboard.svelte";
import Labels from "./Labels.svelte";
import Layouts from "./Layouts.svelte";
import Legend from "./Legend.svelte";
import LegendPale from "./LegendPale.svelte";
import LegendRules from "./LegendRules.svelte";
import Lines from "./Lines.svelte";
import ManyIds from "./ManyIds.svelte";
import Marks from "./Marks.svelte";
import MarksJoined from "./MarksJoined.svelte";
import Menu from "./Menu.svelte";
import MenuAlone from "./MenuAlone.svelte";
import Opened from "./Opened.svelte";
import OverviewMap from "./OverviewMap.svelte";
import OwnLayout from "./OwnLayout.svelte";
import Placed from "./Placed.svelte";
import Pills from "./Pills.svelte";
import Pointing from "./Pointing.svelte";
import Panes from "./Panes.svelte";
import Png from "./Png.svelte";
import Props from "./Props.svelte";
import Legible from "./Legible.svelte";
import RadialRoom from "./RadialRoom.svelte";
import Readme from "./Readme.svelte";
import Resize from "./Resize.svelte";
import Restyle from "./Restyle.svelte";
import Scheme from "./Scheme.svelte";
import Search from "./Search.svelte";
import SearchEdges from "./SearchEdges.svelte";
import Served from "./Served.svelte";
import Settle from "./Settle.svelte";
import Styles from "./Styles.svelte";
import Text from "./Text.svelte";
import TextSigns from "./TextSigns.svelte";
import Two from "./Two.svelte";
import Whole from "./Whole.svelte";

const page = new URLSearchParams(location.search).get("case") ?? "sample";
if (page === "restyle") mount(Restyle, { target: document.body });
else if (page === "legend") mount(Legend, { target: document.body });
else if (page.startsWith("boxes-"))
  mount(Boxes, { target: document.body, props: { page } });
else if (page.startsWith("met-"))
  mount(BoxesMet, { target: document.body, props: { page } });
else if (page === "legend-rules") mount(LegendRules, { target: document.body });
else if (page === "legend-pale") mount(LegendPale, { target: document.body });
else if (page === "many-ids") mount(ManyIds, { target: document.body });
else if (page === "marks") mount(Marks, { target: document.body });
else if (page === "marks-joined") mount(MarksJoined, { target: document.body });
else if (page === "menu-alone") mount(MenuAlone, { target: document.body });
else if (page.startsWith("menu"))
  mount(Menu, { target: document.body, props: { page } });
else if (page.startsWith("gestures-"))
  mount(Gestures, { target: document.body, props: { page } });
else if (page.startsWith("scheme"))
  mount(Scheme, { target: document.body, props: { page } });
else if (page === "gone") mount(Gone, { target: document.body });
else if (page.startsWith("changed-"))
  mount(Changed, { target: document.body, props: { page } });
else if (page.startsWith("placed"))
  mount(Placed, { target: document.body, props: { page } });
else if (page === "chooser") mount(Chooser, { target: document.body });
else if (page === "chosen") mount(Chosen, { target: document.body });
else if (page === "fetched") mount(Fetched, { target: document.body });
else if (page.startsWith("focus"))
  mount(Focus, { target: document.body, props: { page } });
else if (page.startsWith("search-edges"))
  mount(SearchEdges, { target: document.body, props: { page } });
else if (page.startsWith("search"))
  mount(Search, { target: document.body, props: { page } });
else if (page.startsWith("content-"))
  mount(Content, { target: document.body, props: { page } });
else if (page.startsWith("controls"))
  mount(Controls, { target: document.body, props: { page } });
else if (page.startsWith("keep-"))
  mount(Keep, { target: document.body, props: { page } });
else if (page.startsWith("keys"))
  mount(Keyboard, { target: document.body, props: { page } });
else if (page.startsWith("act-"))
  mount(Interaction, { target: document.body, props: { page } });
else if (page.startsWith("pills"))
  mount(Pills, { target: document.body, props: { page } });
else if (page.startsWith("point"))
  mount(Pointing, { target: document.body, props: { page } });
else if (page.startsWith("legible-"))
  mount(Legible, { target: document.body, props: { page } });
else if (page.startsWith("labels-"))
  mount(Labels, { target: document.body, props: { page } });
else if (page.startsWith("layout-"))
  mount(Layouts, { target: document.body, props: { page } });
else if (page === "dashes-ranks") mount(DashesRanks, { target: document.body });
else if (page === "dashes")
  mount(Dashes, { target: document.body, props: { width: 4 } });
else if (page === "dashes-thin")
  mount(Dashes, { target: document.body, props: { width: 0.5 } });
else if (page === "dashes-wide")
  mount(Dashes, { target: document.body, props: { width: 12 } });
else if (page.startsWith("lines-"))
  mount(Lines, { target: document.body, props: { page } });
else if (page.startsWith("own-"))
  mount(OwnLayout, { target: document.body, props: { page } });
else if (page.startsWith("map"))
  mount(OverviewMap, { target: document.body, props: { page } });
else if (page === "props")
  mount(Props, { target: document.body, props: { page } });
else if (page === "opened") mount(Opened, { target: document.body });
else if (page === "two") mount(Two, { target: document.body });
else if (page.startsWith("radial-room"))
  mount(RadialRoom, { target: document.body, props: { page } });
else if (page === "readme") mount(Readme, { target: document.body });
else if (page.startsWith("resize-"))
  mount(Resize, { target: document.body, props: { page } });
else if (page.startsWith("pane-"))
  mount(Panes, { target: document.body, props: { page } });
else if (page.startsWith("png-"))
  mount(Png, { target: document.body, props: { page } });
else if (page.startsWith("served"))
  hydrate(Served, {
    target: document.querySelector("#served")!,
    props: { page },
  });
else if (page.startsWith("settle-"))
  mount(Settle, { target: document.body, props: { page } });
else if (page.startsWith("style-"))
  mount(Styles, { target: document.body, props: { page } });
else if (page.startsWith("text-signs"))
  mount(TextSigns, { target: document.body, props: { page } });
else if (page.startsWith("text"))
  mount(Text, { target: document.body, props: { page } });
else if (page.startsWith("whole-"))
  mount(Whole, { target: document.body, props: { page } });
else mount(App, { target: document.body });
