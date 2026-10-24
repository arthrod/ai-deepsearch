import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    REDIS_URL: z.string().url(),
    AUTH_SECRET: z.string().optional(),
    DATABASE_URL: z.string().url(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    GOOGLE_GENERATIVE_AI_API_KEY: z.string(),
    SERPER_API_KEY: z.string(),
    LANGFUSE_SECRET_KEY: z.string().optional().default(""),
    LANGFUSE_PUBLIC_KEY: z.string().optional().default(""),
    LANGFUSE_BASEURL: z.string().optional().default("https://cloud.langfuse.com"),
    EVAL_DATASET: z.enum(["dev", "ci", "regression"]).default("dev"),
    SEARCH_RESULTS_COUNT: z.coerce.number().default(5),
  },
  client: {},
  runtimeEnv: {
    REDIS_URL: process.env.REDIS_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    DATABASE_URL: process.env.DATABASE_URL,
    NODE_ENV: process.env.NODE_ENV,
    GOOGLE_GENERATIVE_AI_API_KEY: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    SERPER_API_KEY: process.env.SERPER_API_KEY,
    LANGFUSE_SECRET_KEY: process.env.LANGFUSE_SECRET_KEY,
    LANGFUSE_PUBLIC_KEY: process.env.LANGFUSE_PUBLIC_KEY,
    LANGFUSE_BASEURL: process.env.LANGFUSE_BASEURL,
    EVAL_DATASET: process.env.EVAL_DATASET,
    SEARCH_RESULTS_COUNT: process.env.SEARCH_RESULTS_COUNT,
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
