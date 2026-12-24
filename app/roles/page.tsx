import { PageHero } from "@/components/LayerBlocks";
import { RoleExplorer } from "@/components/RoleExplorer";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("從你的身分讀起", "準買方、屋主、銀行、建商、都更地主、法院，以及估價師、律師、會計師、地政士、經紀人員、租賃業者：不同身分看不動產價格的順序。", "/roles");

export default function RolesPage() {
  return (
    <>
      <PageHero en="WHO YOU ARE" title="從你的身分讀起">
        選一個最接近你的身分，看該先盯哪幾層、看價的順序是什麼。
      </PageHero>
      <section className="section" style={{ paddingTop: 28 }}>
        <div className="container">
          <RoleExplorer />
        </div>
      </section>
    </>
  );
}
