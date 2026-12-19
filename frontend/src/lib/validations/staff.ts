import { z } from "zod";

export const addStaffSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters"),
  email: z
    .string()
    .trim()
    .min(1, "Email address is required")
    .email("Enter a valid email address"),
  phone: z.string().trim().optional(),
  role: z.enum(["STOREKEEPER", "SALES_REP"], {
    message: "Please select a staff role",
  }),
  location: z.string().trim().optional(),
});

export type AddStaffFormValues = z.infer<typeof addStaffSchema>;
