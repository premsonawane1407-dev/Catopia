"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Bookmark, BookOpen, Check, ChevronRight, Compass, PawPrint, Search, Share2, Sparkles } from "lucide-react";
import PawChronicles from "./paw-chronicles";

type Collection = "Meet the Cats" | "Cat Curiosities" | "Cat Through Time" | "The Cat Toolkit";
type PawView = "home" | "collection" | "all" | "library" | "quiz" | "trail" | "article";
type Entry = { id: string; title: string; deck: string; collection: Collection; kind: string; image: string; body: string; source: string; url: string };

const collections: { name: Collection; deck: string; tone: string; icon: string; images: string[] }[] = [
  { name: "Meet the Cats", deck: "Breeds, wild felines, anatomy and the family tree.", tone: "sage", icon: "01", images: ["/images/paw/meet-cats-01.jpg", "/images/paw/meet-cats-03.jpg", "/images/paw/meet-cats-05.jpg"] },
  { name: "Cat Curiosities", deck: "Small questions about how cats sense and move through life.", tone: "lilac", icon: "02", images: ["/images/paw/curiosity-01.jpg", "/images/paw/curiosity-02.jpg", "/images/paw/curiosity-03.jpg"] },
  { name: "Cat Through Time", deck: "The long, surprising history cats share with people.", tone: "clay", icon: "03", images: ["/images/paw/through-time-01.jpg", "/images/paw/through-time-02.jpg", "/images/paw/through-time-06.jpg"] },
  { name: "The Cat Toolkit", deck: "Thoughtful starting points for play, home and everyday care.", tone: "blue", icon: "04", images: ["/images/paw/toolkit-01.jpg", "/images/paw/toolkit-04.jpg", "/images/paw/toolkit-06.jpg"] },
];

const entries: Entry[] = [
  { id: "whiskers", title: "Whiskers read the nearby world", deck: "Those delicate hairs help cats sense close objects and movement around them.", collection: "Cat Curiosities", kind: "SENSES · 3 MIN READ", image: "/images/paw/curiosity-01.jpg", body: "A cat’s whiskers are specialized tactile hairs. They can pick up close-range contact and movement, helping a cat gather information about the space immediately around its face. Whiskers are sensitive structures; never trim or pull them.", source: "VCA Animal Hospitals · Functions of Cat & Dog Whiskers", url: "https://vcahospitals.com/resources/lifestyle-cat/whiskers-radar-sensors-and-more" },
  { id: "tiger-family", title: "A tiger belongs to the cat family", deck: "A quick look at one of the largest members of Felidae—and the conservation work around it.", collection: "Meet the Cats", kind: "WILD FELINES · FIELD NOTE", image: "/images/paw/meet-cats-03.jpg", body: "Tigers are members of the family Felidae. The Smithsonian’s National Zoo describes the conservation status of tiger populations and the work supporting them. Wild feline species are wildlife, not pets.", source: "Smithsonian’s National Zoo · Tiger", url: "https://nationalzoo.si.edu/animals/tiger" },
  { id: "cats-at-sea", title: "How cats travelled with people", deck: "On ships, a useful talent helped cats move between ports and across cultures.", collection: "Cat Through Time", kind: "HISTORY · ARCHIVE NOTE", image: "/images/paw/through-time-01.jpg", body: "Cats were valued aboard ships for controlling rodents. Smithsonian’s account traces how that role helped cats travel with people and spread through port communities. The wider story of domestication is still pieced together from archaeological and genetic evidence.", source: "Smithsonian Magazine · A Brief History of Traveling With Cats", url: "https://www.smithsonianmag.com/travel/traveling-cats-brief-history-180963433/" },
  { id: "behavior-health", title: "When behavior changes, start with care", deck: "A behavior shift can have many causes. A veterinarian can help rule out a medical issue.", collection: "The Cat Toolkit", kind: "WELLBEING · CARE NOTE", image: "/images/paw/toolkit-04.jpg", body: "Cornell’s Feline Health Center advises that the first step when addressing aggression is to make sure there is no medical reason for the behavior. This is general educational information, not a diagnosis; consult a veterinarian about changes in an individual cat.", source: "Cornell Feline Health Center · Feline Behavior Problems: Aggression", url: "https://www.vet.cornell.edu/departments-centers-and-institutes/cornell-feline-health-center/health-information/feline-health-topics/feline-behavior-problems-aggression" },
  { id: "scratching", title: "Make room for scratching", deck: "A practical guide to redirecting scratching with suitable surfaces and placement.", collection: "The Cat Toolkit", kind: "HOME & ENRICHMENT · GUIDE", image: "/images/paw/toolkit-06.jpg", body: "Cornell’s destructive behavior guide recommends placing a scratching post near a spot the cat already chooses. The guide also cautions against startling or punishing a cat for scratching. Choose advice with your own cat’s needs in mind.", source: "Cornell Feline Health Center · Destructive Behavior (PDF)", url: "https://www.vet.cornell.edu/sites/default/files/Destructive%20Behavior_2021_Accessible.pdf" },
];

const quizQuestions = [
  { q: "Which family do tigers belong to?", answers: ["Felidae", "Canidae", "Mustelidae"], correct: 0, note: "The Smithsonian National Zoo lists the tiger’s family as Felidae.", source: "https://nationalzoo.si.edu/animals/tiger" },
  { q: "What kind of hairs are cat whiskers?", answers: ["Decorative coat hairs", "Specialized tactile hairs", "Feathers"], correct: 1, note: "VCA describes whiskers as sensitive tactile tools that help cats detect nearby objects and movement.", source: "https://vcahospitals.com/resources/lifestyle-cat/whiskers-radar-sensors-and-more" },
  { q: "What was one historic role of cats aboard ships?", answers: ["Controlling rodents", "Guiding by stars", "Carrying messages"], correct: 0, note: "Smithsonian describes cats as useful rodent catchers aboard ships.", source: "https://www.smithsonianmag.com/travel/traveling-cats-brief-history-180963433/" },
];

export default function PawScreen({ utcDay, query, setQuery }: { utcDay: number; query: string; setQuery: (value: string) => void }) {
  const [view, setView] = useState<PawView>("home");
  const [previousView, setPreviousView] = useState<PawView>("home");
  const [collection, setCollection] = useState<Collection>("Meet the Cats");
  const [saved, setSaved] = useState<string[]>([]);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [question, setQuestion] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const activeView: PawView = query ? "collection" : view;
  const factEntry = entries[utcDay % entries.length];
  const visibleEntries = useMemo(() => entries.filter((item) => {
    const matchesCollection = activeView !== "collection" || Boolean(query) || item.collection === collection;
    const matchesQuery = `${item.title} ${item.deck} ${item.collection} ${item.kind}`.toLowerCase().includes(query.toLowerCase());
    const matchesSaved = activeView !== "library" || saved.includes(item.id);
    return matchesCollection && matchesQuery && matchesSaved;
  }), [activeView, collection, query, saved]);

  const openCollection = (name: Collection) => { setCollection(name); setQuery(""); setView("collection"); };
  const saveEntry = (id: string) => setSaved((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const openArticle = (item: Entry) => { setEntry(item); setPreviousView(activeView); setView("article"); };
  const shareEntry = async (item: Entry) => {
    const shareData = { title: item.title, text: item.deck, url: item.url };
    if (navigator.share) await navigator.share(shareData).catch(() => undefined);
    else await navigator.clipboard?.writeText(item.url).catch(() => undefined);
  };
  const title = activeView === "home" ? "Explore the world of cats." : activeView === "library" ? "Your little library." : activeView === "quiz" ? "A quick feline quiz." : activeView === "trail" ? "A learning trail." : activeView === "article" ? entry?.title ?? "A field note" : activeView === "all" ? "Explore more" : collection;

  return <main className="paw-hub">
    <header className="paw-header"><button className="paw-wordmark" onClick={() => { setView("home"); setQuery(""); }} aria-label="PAW home"><span className="paw-mark"><PawPrint size={21} strokeWidth={1.8} /></span><span><b>PAW</b><small>EXPLORE THE WORLD OF CATS</small></span></button><button className="paw-library-link" onClick={() => { setView("library"); setQuery(""); }}><Bookmark size={16} /> <span>My library</span><i>{saved.length}</i></button></header>
    <nav className="paw-subnav" aria-label="PAW sections"><button className={activeView === "home" ? "is-active" : ""} onClick={() => { setView("home"); setQuery(""); }}><Compass size={14} /> Overview</button>{collections.map((item) => <button key={item.name} className={activeView === "collection" && collection === item.name ? "is-active" : ""} onClick={() => openCollection(item.name)}>{item.name}</button>)}</nav>

    {activeView === "home" && <>
      <section className="paw-hero"><div className="paw-hero-copy"><p className="paw-eyebrow"><Sparkles size={13} /> DISCOVER SOMETHING NEW</p><h1>A little more<br /><em>curious</em> about cats?</h1><p>Find a breed, uncover a mystery, or learn something unexpected.</p><div className="paw-hero-actions"><button onClick={() => document.getElementById("paw-explore")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Start exploring <ArrowRight size={15} /></button></div></div><div className="paw-hero-art"><Image src="/images/paw/curiosity-02.jpg" alt="Reference photo of an orange cat looking toward the camera" fill priority sizes="(max-width: 760px) 90vw, 48vw" /><span className="paw-photo-note">SAMPLE PORTRAIT · NOT A CAT PROFILE</span></div></section>
      <section className="paw-collection-section" id="paw-explore"><div className="paw-section-head"><div><h2>Explore PAW</h2></div></div><div className="paw-collections">{collections.map((item) => {
        const shortDeck: Record<Collection, string> = { "Meet the Cats": "Breeds and wild felines.", "Cat Curiosities": "Behaviour and science.", "Cat Through Time": "History and culture.", "The Cat Toolkit": "Care and everyday life." };
        return <button key={item.name} className={`paw-board-card tone-${item.tone}`} onClick={() => openCollection(item.name)}><span className="paw-board-collage">{item.images.map((image, index) => <span key={`${image}-${index}`} className={`paw-board-image board-image-${index + 1}`}><Image src={image} alt="" fill sizes="(max-width: 580px) 45vw, 22vw" /></span>)}</span><span className="paw-board-info"><span><b>{item.name}</b><small>{shortDeck[item.name]}</small></span><ArrowRight size={16} /></span></button>;
      })}</div><p className="paw-board-note">Images are visual references; they are not verified profiles or documentary sources.</p></section>
      <section className="paw-discovery-row"><div className="paw-section-head compact"><h2>Today&apos;s Discovery</h2></div><article className="paw-fact-card"><div className="paw-discovery-image"><Image src={factEntry.image} alt="Sample cat portrait shown as a visual reference, not as the featured subject" fill sizes="(max-width: 760px) 92vw, 28vw" /><span>SAMPLE PORTRAIT</span></div><div className="paw-discovery-copy"><div className="paw-card-kicker"><span>{factEntry.collection} · {factEntry.kind}</span><div><button onClick={() => saveEntry(factEntry.id)} aria-pressed={saved.includes(factEntry.id)}>{saved.includes(factEntry.id) ? <Check size={15} /> : <Bookmark size={15} />}{saved.includes(factEntry.id) ? "Saved" : "Save"}</button><button onClick={() => void shareEntry(factEntry)} aria-label="Share today's discovery"><Share2 size={15} /></button></div></div><h2>{factEntry.title}</h2><p>{factEntry.deck}</p><button className="paw-text-link" onClick={() => openArticle(factEntry)}>Explore <ArrowRight size={14} /></button><small>Today&apos;s pick · rotates daily · <a href={factEntry.url} target="_blank" rel="noreferrer">Read source</a></small></div></article></section>
      <section className="paw-featured-section"><div className="paw-section-head compact"><div><h2>Explore more</h2></div><button className="paw-text-link" onClick={() => setView("all")}>View all <ArrowRight size={14} /></button></div><EntryGrid items={entries.slice(0, 4)} saved={saved} onOpen={openArticle} onSave={saveEntry} /></section>
      <section className="paw-trails-section paw-trails-compact"><div className="paw-section-head compact"><div><h2>Learning trails</h2></div><button className="paw-text-link" onClick={() => setView("trail")}>See the trail <ArrowRight size={14} /></button></div><button className="paw-trail-card" onClick={() => setView("trail")}><span className="paw-trail-number">01</span><span><b>Noticing the feline world</b><small>Three source-linked notes</small></span><span className="paw-trail-state">Start trail</span><ArrowRight size={16} /></button></section>
      <p className="paw-data-note">Sample portraits are visual references. PAW notes link to their sources; saved items and trail activity stay in this preview.</p>
    </>}

    {activeView === "collection" && <CollectionView collection={collection} query={query} visibleEntries={visibleEntries} saved={saved} onBack={() => { setView("home"); setQuery(""); }} onOpen={openArticle} onSave={saveEntry} onQuiz={() => { setQuestion(0); setAnswer(null); setScore(0); setDone(false); setView("quiz"); }} />}

    {activeView === "all" && <section className="paw-results-view"><div className="paw-collection-intro"><button className="paw-back" onClick={() => setView("home")}><ArrowLeft size={14} /> PAW overview</button><p className="paw-eyebrow">PAW FIELD NOTES</p><h1>Explore more</h1><p>Every sourced note currently in the preview.</p></div><EntryGrid items={entries} saved={saved} onOpen={openArticle} onSave={saveEntry} /></section>}

    {activeView === "library" && <section className="paw-results-view"><div className="paw-collection-intro"><button className="paw-back" onClick={() => setView("home")}><ArrowLeft size={14} /> PAW overview</button><p className="paw-eyebrow">KEPT CLOSE</p><h1>{title}</h1><p>Your saved field notes stay in this preview session.</p></div>{visibleEntries.length ? <EntryGrid items={visibleEntries} saved={saved} onOpen={(item) => { setEntry(item); setView("article"); }} onSave={saveEntry} /> : <div className="paw-empty"><Bookmark size={22} /><b>Your library is waiting for its first note.</b><span>Save a fact or field note to keep it here while this preview is open.</span><button onClick={() => setView("home")}>Find something curious</button></div>}</section>}

    {activeView === "article" && entry && <article className="paw-article"><button className="paw-back" onClick={() => setView(previousView)}><ArrowLeft size={14} /> Back to browsing</button><div className="paw-article-layout"><div className="paw-article-copy"><p className="paw-eyebrow">{entry.kind} · SOURCED FIELD NOTE</p><h1>{entry.title}</h1><p className="paw-article-deck">{entry.deck}</p><p>{entry.body}</p><div className="paw-source-card"><BookOpen size={16} /><span><b>Read the reference</b><small>{entry.source}</small></span><a href={entry.url} target="_blank" rel="noreferrer" aria-label={`Open source: ${entry.source}`}><ArrowRight size={15} /></a></div><div className="paw-article-actions"><button onClick={() => saveEntry(entry.id)}>{saved.includes(entry.id) ? <Check size={15} /> : <Bookmark size={15} />}{saved.includes(entry.id) ? "Saved to library" : "Save this note"}</button><button onClick={() => void shareEntry(entry)}><Share2 size={15} /> Share reference</button></div><p className="paw-care-note">Educational reading only. For a specific cat&apos;s health or care, speak with a veterinarian.</p></div><div className="paw-article-image"><Image src={entry.image} alt="" fill sizes="(max-width: 760px) 92vw, 38vw" /><span>VISUAL REFERENCE · NOT THE CITED SUBJECT</span></div></div></article>}

    {activeView === "quiz" && <section className="paw-activity"><button className="paw-back" onClick={() => setView("home")}><ArrowLeft size={14} /> PAW overview</button><p className="paw-eyebrow">A SHORT, SOURCE-LED QUIZ</p><h1>{done ? `You got ${score} of ${quizQuestions.length}.` : "A quick feline quiz."}</h1>{done ? <><p>Every answer points back to a reference. Curiosity is the whole point.</p><button className="paw-primary" onClick={() => { setQuestion(0); setAnswer(null); setScore(0); setDone(false); }}>Try again <ArrowRight size={15} /></button></> : <><p className="paw-quiz-count">QUESTION {question + 1} / {quizQuestions.length}</p><h2>{quizQuestions[question].q}</h2><div className="paw-answers">{quizQuestions[question].answers.map((option, index) => <button key={option} className={answer === index ? "is-selected" : ""} onClick={() => { if (answer === null) { setAnswer(index); if (index === quizQuestions[question].correct) setScore((current) => current + 1); } }}>{option}</button>)}</div>{answer !== null && <div className="paw-answer-note"><p>{quizQuestions[question].note}</p><a href={quizQuestions[question].source} target="_blank" rel="noreferrer">Open reference <ArrowRight size={13} /></a><button onClick={() => { if (question + 1 === quizQuestions.length) setDone(true); else setQuestion((current) => current + 1); setAnswer(null); }}>{question + 1 === quizQuestions.length ? "See my result" : "Next question"} <ArrowRight size={14} /></button></div>}</>}</section>}

    {activeView === "trail" && <section className="paw-activity"><button className="paw-back" onClick={() => setView("home")}><ArrowLeft size={14} /> PAW overview</button><p className="paw-eyebrow">THREE SOURCE-LINKED NOTES</p><h1>Noticing the feline world</h1><p>Explore senses and everyday care through three short, sourced reads.</p><div className="paw-lesson-list">{[entries[0], entries[3], entries[4]].map((item, index) => <article key={item.id}><span>0{index + 1}</span><div><b>{item.title}</b><small>{item.deck}</small></div><button onClick={() => openArticle(item)}>Read note <ChevronRight size={15} /></button></article>)}</div><small className="paw-local-note">Trail activity is temporary and stays in this preview.</small></section>}
  </main>;
}

function EntryGrid({ items, saved, onOpen, onSave }: { items: Entry[]; saved: string[]; onOpen: (item: Entry) => void; onSave: (id: string) => void }) {
  return <div className="paw-entry-grid">{items.map((item) => <article className="paw-entry-card" key={item.id}><button className="paw-entry-image" onClick={() => onOpen(item)} aria-label={`Read ${item.title}`}><Image src={item.image} alt="" fill sizes="(max-width: 760px) 92vw, 24vw" /><span>{item.collection.toUpperCase()}</span></button><div className="paw-entry-content"><p>{item.kind}</p><button className="paw-entry-title" onClick={() => onOpen(item)}>{item.title}</button><small>{item.deck}</small><div><button className="paw-text-link" onClick={() => onOpen(item)}>Read field note <ArrowRight size={13} /></button><button className="paw-save" onClick={() => onSave(item.id)} aria-label={saved.includes(item.id) ? "Remove from library" : "Save to library"}>{saved.includes(item.id) ? <Check size={15} /> : <Bookmark size={15} />}</button></div></div></article>)}</div>;
}

function CollectionView({ collection, query, visibleEntries, saved, onBack, onOpen, onSave, onQuiz }: { collection: Collection; query: string; visibleEntries: Entry[]; saved: string[]; onBack: () => void; onOpen: (item: Entry) => void; onSave: (id: string) => void; onQuiz: () => void }) {
  const categoryIntro: Record<Collection, { label: string; note: string }> = {
    "Meet the Cats": { label: "CAT FAMILY & FELINE NOTES", note: "Species and cat-family facts, with individual cat profiles reserved for reviewed records." },
    "Cat Curiosities": { label: "QUESTIONS, BEHAVIOUR & SCIENCE", note: "Short, source-linked answers about how cats sense and move through the world." },
    "Cat Through Time": { label: "HISTORY & CULTURE", note: "Stories about cats and people, with historical claims linked to their sources." },
    "The Cat Toolkit": { label: "CARE & EVERYDAY LIFE", note: "Practical starting points for enrichment and wellbeing. Ask a veterinarian about individual care." },
  };
  return <section className={`paw-results-view paw-category paw-category-${collections.findIndex((item) => item.name === collection)}`}>
    <div className="paw-collection-intro"><button className="paw-back" onClick={onBack}><ArrowLeft size={14} /> PAW overview</button><p className="paw-eyebrow">{query ? "SEARCH RESULTS" : categoryIntro[collection].label}</p><h1>{query ? "Search the field notes." : collection}</h1><p>{query ? `Results for “${query}” across PAW's curated preview.` : categoryIntro[collection].note}</p>{!query && collection === "Cat Curiosities" && <button className="paw-text-link paw-category-quiz" onClick={onQuiz}>Try a short quiz <ArrowRight size={14} /></button>}</div>
    {!query && collection === "Cat Through Time" && <PawChronicles />}
    {query && <div className="paw-result-label">{visibleEntries.length} sourced {visibleEntries.length === 1 ? "note" : "notes"}</div>}
    {visibleEntries.length ? <EntryGrid items={visibleEntries} saved={saved} onOpen={onOpen} onSave={onSave} /> : <div className="paw-empty"><Search size={22} /><b>No field notes match this search yet.</b><span>Try “whiskers,” “tiger,” “history,” or “scratching.”</span><button onClick={onBack}>Back to the overview</button></div>}
  </section>;
}
