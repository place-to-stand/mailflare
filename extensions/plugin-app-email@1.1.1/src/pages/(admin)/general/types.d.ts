export type UnitInputProps = Omit<React.ComponentProps<"input">, "type"> & {
	/** Shown over the right edge of the box, such as "MB" or "days". */
	unit: string;
	/** When set, a warning icon with this text on hover appears next to the unit. */
	warning?: string;
};
