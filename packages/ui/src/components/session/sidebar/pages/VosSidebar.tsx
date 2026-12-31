import { useVosSidebar, type VosProps } from '../../../../hooks/useVosSidebar';

export function VosSidebar(props: VosProps) {
  const { compact } = props;
  const { root, title, expanded, expand, fail, select, hosts, active, check, manage, error, unavailable } = useVosSidebar(props);
  const row = {display:'flex',alignItems:'center',gap:8,width:'100%',minWidth:0,
    padding:'7px 10px',borderRadius:7,cursor:'pointer',color:'inherit',fontSize:'var(--text-ui-label)',border:0} as const;
  return <div data-vos-nav="" ref={root} style={{minWidth:0,flexShrink:0}}>
    <button type="button" title={title} aria-label={title} aria-expanded={expanded}
      style={{...row,background:expanded ? '#8882' : 'transparent'}}
      onClick={() => { fail(false); if (compact) select(''); else expand(!expanded); }}>
      <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" aria-hidden="true">
        <rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/>
        <path d="M6 6h2M6 17h2"/>
      </svg>
      {!compact && <>{title}<span style={{marginInlineStart:'auto',opacity:0.65}}>{expanded ? '⌄' : '›'}</span></>}
    </button>
    {expanded && !compact && <div style={{paddingInlineStart:14,maxHeight:'32vh',overflowY:'auto'}}>
      {hosts.map(h => <button type="button" key={h.id} title={h.origin} aria-pressed={active === h.id}
        style={{...row,background:active === h.id ? '#8883' : 'transparent'}}
        onClick={() => { fail(false); select(h.id); }}>
        <span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',textAlign:'start'}}>
          {h.name}<small style={{display:'block',opacity:0.7}}>{h.conflict ? check : h.origin.replace('https://','')}</small>
        </span>
      </button>)}
      <button type="button" style={{...row,background:active === '' ? '#8883' : 'transparent'}}
        onClick={() => { fail(false); select(''); }}>＋ {manage}</button>
      {error && <small role="alert">{unavailable}</small>}
    </div>}
  </div>;
}
