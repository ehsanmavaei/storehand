import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/server/auth/auth";

const handler = {
  handler: (request: Request) => getAuth().handler(request),
};

export const { GET, POST } = toNextJsHandler(handler);
