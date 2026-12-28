//#region src/index.ts
/**
* Host half of the selection annotations bundle.
*
* All behavior is browser-side: the Host entry only registers the plugin row
* so DSH can load the Client half. No Host services, tools or routes are added.
*/
const name = "selection-annotations";
/** No Host-side setup is required. */
function apply() {}
//#endregion
export { apply, name };
