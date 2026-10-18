import { requireAdmin } from "@/lib/auth/admin";
import { PageHeader } from "@/components/ui/misc";
import { loadMessageKit } from "@/lib/messages/server";
import { MessagesEditor } from "@/components/messages/messages-editor";

export const metadata = { title: "WhatsApp messages" };

export default async function MessagesPage() {
  const { supabase } = await requireAdmin();
  const { templates, images, edited } = await loadMessageKit(supabase);
  return (
    <>
      <PageHeader
        title="WhatsApp messages"
        description="One place for every reminder text in English, Hindi and Gujarati, and the image sent with each reminder type."
      />
      <MessagesEditor templates={templates} images={images} edited={[...edited]} />
    </>
  );
}
