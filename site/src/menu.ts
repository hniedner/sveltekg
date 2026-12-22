// The menu as an application takes it from the package, by name, and what it is given
import type { Component } from "svelte";
import * as kit from "@coding_doc/sveltekg";

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Item {
  readonly label: string;
  readonly onselect: () => void;
  readonly disabled?: boolean | undefined;
}
interface MenuProps {
  at: Point | undefined;
  items: readonly Item[];
  label: string;
  onclose: () => void;
}

const named: { GraphView: unknown; GraphMenu?: Component<MenuProps> } = kit;
export const { GraphMenu } = named;
