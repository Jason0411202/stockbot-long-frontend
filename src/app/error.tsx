"use client";

import { Button } from "@/components/ui/Button";
import { MessageState } from "@/components/ui/feedback";
import { Page } from "@/components/ui/Page";
import { Cell, Sheet } from "@/components/ui/Sheet";

/** 頁面執行出錯時的替代內容；頁首與分頁不受影響，仍可換到別的頁面。 */
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <Page title="這一頁出了問題">
      <Sheet>
        <Cell>
          <MessageState
            tone="error"
            title="畫面顯示不出來"
            description="收到的資料和預期的不一樣，或程式出錯了。可以重試一次；還是不行的話，請先看其他分頁。"
            action={<Button onClick={reset}>重試</Button>}
          />
        </Cell>
      </Sheet>
    </Page>
  );
}
