import type { Metadata } from "next";
import { MaterialForm } from "./material-form";

export const metadata: Metadata = { title: "Add material · MockTalk" };

export default function NewMaterialPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="mb-6 text-2xl font-semibold">Add study material</h1>
      <MaterialForm />
    </div>
  );
}
