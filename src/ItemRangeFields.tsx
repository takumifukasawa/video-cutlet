import { change, type Item } from "./model";
import { translate } from "./preferences";
import { RangeFields } from "./RangeFields";

/** 文字・画像・図形を表示する区間。 */
export const ItemRangeFields = ({ i }: { i: Item }) => (
  <RangeFields
    range={i}
    labels={[
      translate("表示の開始（秒）", "Show from (s)"),
      translate("表示の終了（秒）", "Show until (s)"),
    ]}
    onChange={(next, key) =>
      change(() => Object.assign(i, next), key && i.id + key)
    }
  />
);
