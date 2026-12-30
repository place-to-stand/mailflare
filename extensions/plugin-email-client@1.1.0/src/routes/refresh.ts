import { refreshUser } from "../server/sync";
import { userRoute } from "./shared";

export const POST = userRoute(async ({ env, userId, body }) => refreshUser(env, userId, body.push === true));
