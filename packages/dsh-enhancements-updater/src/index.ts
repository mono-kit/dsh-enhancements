/**
 * Host half of the dsh-enhancements-updater hub bundle.
 *
 * Installation and update checks happen through the existing Plugin Manager Remote from the
 * Client half. This Host row only makes the package a normal independent DSH
 * bundle; it intentionally provides no service other plugins must depend on.
 */
export function apply(): void {}
