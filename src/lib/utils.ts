import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
/** Joins class names; later Tailwind classes win over earlier ones. */
export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
