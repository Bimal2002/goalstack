// Entry for the phone app's copy of the scenes, stills and quotes (window.GSArt).
// Build with `npm run phone:assets`; it writes the phone app's art.js.
export { makeScene, SCENE_LABEL, SCENE_CATS, SCENE_TAGS, PICKABLE_SCENES } from "./scenes";
export { renderStill, drawQuote } from "./still";
export { QUOTES, QUOTE_CATS, pickQuote, defaultQuoteSettings } from "../lib/quotes";
