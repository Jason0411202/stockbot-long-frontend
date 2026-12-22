import type { Metadata } from "next";
import Link from "next/link";

import { MessageState } from "@/components/ui/feedback";
import { Page } from "@/components/ui/Page";
import { Cell, Sheet } from "@/components/ui/Sheet";

export const metadata: Metadata = { title: "找不到這一頁" };

/** 網址沒有對應的頁面。 */
export default function NotFound() {
  return (
    <Page title="找不到這一頁">
      <Sheet>
        <Cell>
          <MessageState
            title="這個網址沒有內容"
            description={
              <>
                網址可能打錯了，或頁面已經移走。可以回到<Link href="/">總覽</Link>，或從分頁選別的頁面。
              </>
            }
          />
        </Cell>
      </Sheet>
    </Page>
  );
}
