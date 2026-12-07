import appIconUrl from "../../../../assets/prod/w2-web-apple-touch-180.png";

export function W2AppIcon(props: { readonly className?: string }) {
  return <img src={appIconUrl} alt="" className={props.className} />;
}
