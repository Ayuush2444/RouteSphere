import type {Metadata} from "next";
import "./style.css";
export const metadata:Metadata={title:"RouteSphere | Logistics operations",description:"Fleet, dispatch and shipment tracking"};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
