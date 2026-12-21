import { z } from "zod";

export const addStaffSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name must be 100 characters or fewer"),
  email: z
    .string()
    .trim()
    .min(1, "Email address is required")
    .email("Enter a valid email address"),
  roles: z
    .array(z.enum(["STOREKEEPER", "SALES_REP"]))
    .min(1, "Please select at least one role"),
  locationId: z.string().optional(),
});

export type AddStaffFormValues = z.infer<typeof addStaffSchema>;
