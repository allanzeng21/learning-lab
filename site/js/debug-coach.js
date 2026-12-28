// Local, deterministic debugging guidance; no model or network calls.
export function diagnose(result){
  if(result.passed)return {key:"passed",title:"All checks passed",tip:"Explain why your code works, then move on."};
  if(result.timedOut)return {key:"timeout",title:"Execution timed out",tip:"Trace a tiny input and verify your loop condition changes on each iteration."};
  const f=(result.results||[]).find(t=>!t.passed);
  const raw=[result.error,result.friendly,f?.actual,f?.message].filter(Boolean).join("\n");
  const cases=[
    [/IndentationError|TabError/i,"indentation","Indentation","Check the flagged line and the line above it. Indent each function, loop and condition body; check return placement."],
    [/SyntaxError|invalid syntax/i,"syntax","Syntax and punctuation","Check for missing colons, commas, brackets and parentheses. Dictionary literals use key: value; updates use =."],
    [/NameError|not defined|Couldn't find/i,"names","Variable or function names","Compare the exact name with its definition. Check singular/plural names and the required function signature."],
    [/AttributeError|has no attribute/i,"methods","Method recall","Check type(object) first. Verify the exact method and parentheses, e.g. dict.items() or list.append()."],
    [/IndexError|out of range/i,"indexing","Indexing and boundaries","Print the index and len(sequence) before accessing it. Check the exclusive range stop and any i+1 or i-1 access."],
    [/KeyError/i,"dictionary","Dictionary key","Print the key and available keys. Is the grouping key the symbol or value? If absent keys are expected, consider .get(key, default)."],
    [/ZeroDivisionError/i,"edge","Zero denominator","Inspect the denominator and the spec's empty or zero-input behavior."],
    [/TypeError/i,"types","Type mismatch","Print type() for the object and argument. Is a loop variable an individual number while the full input is a list?"],
    [/ValueError/i,"values","Value or unpacking","Inspect the input shape, legal values, and number of values unpacked."]
  ];
  for(const [re,key,title,tip] of cases)if(re.test(raw))return {key,title,tip};
  if(String(f?.actual)==="None"||/returned None/i.test(raw))return {key:"return",title:"Missing return value",tip:"Check that the function returns rather than prints. Trace every required branch and return after collecting results."};
  return {key:"logic",title:"Unexpected result",tip:"Trace the first failed case by hand. Check the result shape, initialization, key/index and loop boundaries. Change one thing and check again."};
}
// What the lesson is teaching, read from its own Markdown: title, goal and Concept headings.
export function lessonConcept(md){
  const section=md.split(/^## Concept[ \t]*$/m)[1]?.split(/^## /m)[0]||"";
  return {
    title:md.match(/^# (.+)$/m)?.[1].trim()||"",
    goal:md.match(/^\*\*Goal:\*\*\s*([\s\S]+?)(?=\n\s*\n|$(?![\s\S]))/m)?.[1].trim()||"",
    topics:[...section.matchAll(/^### (?:\d+\.\s*)?(.+)$/gm)].map(m=>m[1].trim())
  };
}
// Only the first thing that went wrong. Expected values of hidden tests never leave the page,
// and neither do their messages, which can quote the expected value.
function firstFeedback(problem,result){
  if(result.timedOut)return ["Execution timed out after 5 seconds."];
  if(result.error)return [result.error.trim(),result.friendly];
  const f=(result.results||[]).find(t=>!t.passed);
  if(!f)return [];
  const hidden=problem.hide_expected||f.hide_expected;
  return ["First failed check: "+f.name,f.actual!=null?"Got: "+f.actual:null,
    hidden?"The expected value is hidden in my course. Don't guess or state it.":f.expected!=null?"Expected: "+f.expected:null,
    hidden?null:f.message];
}
export function tutorBrief(problem,code,result,concept={}){
  const lines=(...parts)=>parts.filter(Boolean).join("\n");
  return [
    "Tutor me on one Quant Lab exercise (Python for quantitative trading). Find the first step where my attempt goes wrong and give me exactly one hint about it. Don't write corrected code or the solution. Then ask me for a fresh attempt and wait.",
    lines(concept.title&&(/^Lesson /.test(concept.title)?"":"Lesson: ")+concept.title,concept.goal&&"Goal: "+concept.goal,concept.topics?.length&&"Concepts covered: "+concept.topics.join("; ")),
    lines("Exercise: "+problem.title,problem.spec),
    "My attempt:\n```python\n"+code.trimEnd()+"\n```",
    "First feedback:\n"+lines(...firstFeedback(problem,result))
  ].filter(Boolean).join("\n\n");
}
