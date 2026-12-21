import { PageHero } from "@/components/LayerBlocks";
import { NotesList } from "@/components/NotesList";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("估價師手記", "估價師歷年寫過的專欄、投書、期刊文章與專訪摘要，從一件經手的案子或一則新聞起手，用估價的方法拆開來看。", "/notes");

export default function NotesPage() {
  return (
    <>
      <PageHero en="FIELD NOTES" title="估價師手記">
        估價師歷年的專欄、投書與專訪：每篇從一件案子或一則新聞起手，用估價的方法拆開來看。
      </PageHero>
      <section className="section" style={{ paddingTop: 28 }}>
        <div className="container">
          <NotesList />
          <p className="disclaimer notes-disc">每篇可以展開三個重點，全文請洽原刊物。較早的文章談到的制度，部分已經修法，文中會註明。</p>
        </div>
      </section>
    </>
  );
}
