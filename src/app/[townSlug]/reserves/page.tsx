import {redirect} from "next/navigation";
export default async function LegacyReserves({params}:{params:Promise<{townSlug:string}>}) { const {townSlug}=await params; redirect(`/${townSlug}/financial-health`); }
