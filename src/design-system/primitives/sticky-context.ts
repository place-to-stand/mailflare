"use client";

import { createContext } from "react";

/** True inside `StickyActions` once it has stuck to the top; compact controls read it. */
export const StickyContext = createContext(false);
