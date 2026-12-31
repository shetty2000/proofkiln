import { redirect } from "next/navigation";
/** Earlier address of the page where a new password is chosen. */
export default function Page() {
  redirect("/new-password");
}
