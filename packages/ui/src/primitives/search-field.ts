import { createFocusRecovery, definePrimitive } from "@ui-sdk/core";

/**
 * Accessible headless search-field primitive built with @ui-sdk/core.
 * Automatically recovers focus back to the input when the clear button is pressed.
 */
export const searchFieldPrimitive = definePrimitive({
  name: "parvis-search-field",
  state: () => ({ value: "" }),
  api: (context) => ({
    set: (value: string) => context.store.set({ value }),
    recovery: createFocusRecovery({
      fallback: () => context.element("input"),
    }),
  }),
  slots: (slot) => ({
    input: slot({
      attrs: (state) => ({
        value: state.value,
        type: "search",
      }),
      on: {
        input: (event, { api }) => {
          const target = event.target;
          if (target !== null && "value" in target && typeof target.value === "string") {
            api.set(target.value);
          }
        },
      },
    }),
    clear: slot({
      present: (state) => state.value !== "",
      attrs: () => ({
        type: "button",
        "aria-label": "Clear search",
      }),
      press: ({ api }) => api.set(""),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
  }),
});
