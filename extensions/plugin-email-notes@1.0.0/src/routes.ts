import * as notes from "./routes/notes";
import * as note from "./routes/note";
import * as avatar from "./routes/avatar";

/** Served at the same addresses as before notes were a plugin, under /api/. */
export default {
	"messages/[messageId]/notes": notes,
	"messages/[messageId]/notes/[noteId]": note,
	"messages/[messageId]/notes/avatar/[userId]": avatar,
};
