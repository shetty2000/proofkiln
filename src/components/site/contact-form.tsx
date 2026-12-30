"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useForm } from "../use-form";
import { Button } from "../ui/button";
import { Notice } from "../ui/display";
import { Field, Input, Select, Textarea } from "../ui/field";
/** Contact form with a confirmation message. */
export function ContactForm() {
  const f = useForm();
  /** True once the message has been accepted. */
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <div role="status" className="rounded-md border border-line bg-white p-7">
        <h2 className="text-2xl">Message saved</h2>
        <p className="mt-2 text-mute-ink">It is in our inbox. We reply to the address you gave.</p>
        <Button variant="outline" className="mt-5" onClick={() => setSent(false)}>
          Write another
        </Button>
      </div>
    );
  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={f.submit(async (v) => {
        await api("POST", "/api/contact", v);
        setSent(true);
      })}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" error={f.fields.name}>
          {(p) => <Input {...p} name="name" autoComplete="name" />}
        </Field>
        <Field label="Email" error={f.fields.email}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" />}
        </Field>
      </div>
      <Field label="About">
        {(p) => (
          <Select {...p} name="topic">
            <option>A product</option>
            <option>A large or unusual order</option>
            <option>An order I placed</option>
            <option>Something else</option>
          </Select>
        )}
      </Field>
      <Field label="Message" error={f.fields.message}>
        {(p) => <Textarea {...p} name="message" rows={6} />}
      </Field>
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <div>
        <Button type="submit" busy={f.busy}>
          Send message
        </Button>
      </div>
    </form>
  );
}
