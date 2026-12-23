import type { HTMLAttributes, ReactElement, ReactNode } from 'react';
/** A row of plain <button> children; the chosen one carries the class `active`. */
export default function GlassSwitch(props: HTMLAttributes<HTMLElement> & { as?: 'div' | 'nav'; children?: ReactNode }): ReactElement;
