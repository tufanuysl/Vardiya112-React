import React from 'react';
import type { LegalSection } from '../../legal/kvkk';

/** Aydınlatma metnini ve koşulları başlık başlık çizer. */
export const LegalText: React.FC<{ sections: LegalSection[]; isLight: boolean }> = ({ sections, isLight }) => (
  <div className="space-y-4">
    {sections.map((section) => (
      <section key={section.title}>
        <h3 className="text-sm font-bold">{section.title}</h3>
        <div className={`mt-1 text-[13px] leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
          {section.paragraphs?.map((text) => (
            <p key={text} className="mt-1">
              {text}
            </p>
          ))}
          {section.items && (
            <ul className="mt-1 list-disc pl-5 space-y-1">
              {section.items.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
        </div>
      </section>
    ))}
  </div>
);
