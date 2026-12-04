"use client";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const choices = [["system","تلقائي",Monitor],["light","فاتح",Sun],["dark","داكن",Moon]] as const;
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted,setMounted] = useState(false);
  useEffect(()=>setMounted(true),[]);
  const active = choices.find(([key])=>mounted && key===theme) ?? choices[0];
  const Icon = active[2];
  return <DropdownMenu dir="rtl">
    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="اختيار مظهر الموقع"><Icon /></Button></DropdownMenuTrigger>
    <DropdownMenuContent>{choices.map(([key,label,Symbol])=><DropdownMenuItem key={key} role="menuitemradio" aria-checked={active[0]===key} onSelect={()=>setTheme(key)}>
      <Symbol />{label}{active[0]===key && <Check className="ms-auto" />}
    </DropdownMenuItem>)}</DropdownMenuContent>
  </DropdownMenu>;
}
