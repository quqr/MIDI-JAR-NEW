//! 平台条件豁免：本文件的部分条目仅被桌面代码消费。
#![cfg_attr(not(desktop), allow(dead_code))]
use std::collections::BTreeMap;
use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MidiRouteRaw {
    pub input: String,
    pub output: String,
    #[serde(rename = "type")]
    pub route_type: String,
    pub enabled: bool,
}
#[derive(Debug, Clone)]
pub struct MidiRoute {
    pub input: String,
    pub output: String,
    pub route_type: String,
    pub enabled: bool,
}
impl MidiRoute {
    pub fn from_raw(raw: MidiRouteRaw) -> Self {
        Self {
            input: raw.input,
            output: raw.output,
            route_type: raw.route_type,
            enabled: raw.enabled,
        }
    }
    pub fn is_same(&self, other: &Self) -> bool {
        self.route_type == other.route_type
            && self.input == other.input
            && self.output == other.output
    }
    pub fn to_api(&self) -> MidiRouteRaw {
        MidiRouteRaw {
            input: self.input.clone(),
            output: self.output.clone(),
            route_type: self.route_type.clone(),
            enabled: self.enabled,
        }
    }
}
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OutputTarget {
    Internal,
    Physical(String),
}
pub type RouteGroups = BTreeMap<String, Vec<OutputTarget>>;
pub fn group_routes_by_input(routes: &[MidiRoute]) -> RouteGroups {
    let mut groups: RouteGroups = BTreeMap::new();
    for route in routes.iter().filter(|r| r.enabled) {
        let target = if route.route_type == "internal" {
            OutputTarget::Internal
        } else {
            OutputTarget::Physical(route.output.clone())
        };
        let entry = groups.entry(route.input.clone()).or_default();
        if !entry.contains(&target) {
            entry.push(target);
        }
    }
    groups
}
#[derive(Debug, Default, PartialEq)]
pub struct GroupDiff {
    pub to_rebuild: Vec<String>,
    pub kept: Vec<String>,
    pub removed: Vec<String>,
}
pub fn diff_groups(old: &RouteGroups, new: &RouteGroups) -> GroupDiff {
    let mut diff = GroupDiff::default();
    for (input, new_targets) in new {
        match old.get(input) {
            Some(old_targets) if targets_equal(old_targets, new_targets) => {
                diff.kept.push(input.clone());
            }
            _ => diff.to_rebuild.push(input.clone()),
        }
    }
    for input in old.keys() {
        if !new.contains_key(input) {
            diff.removed.push(input.clone());
        }
    }
    diff
}
fn targets_equal(a: &[OutputTarget], b: &[OutputTarget]) -> bool {
    a.len() == b.len() && a.iter().all(|t| b.contains(t))
}
#[cfg(test)]
mod tests {
    use super::*;
    fn route(input: &str, output: &str, route_type: &str) -> MidiRoute {
        MidiRoute {
            input: input.into(),
            output: output.into(),
            route_type: route_type.into(),
            enabled: true,
        }
    }
    #[test]
    fn groups_by_input_and_dedups_targets() {
        let routes = vec![
            route("in1", "outA", "physical"),
            route("in1", "outB", "physical"),
            route("in1", "outA", "physical"), // 重复目标应去重
            route("in2", "internal-x", "internal"),
        ];
        let groups = group_routes_by_input(&routes);
        assert_eq!(groups.len(), 2);
        assert_eq!(
            groups["in1"],
            vec![
                OutputTarget::Physical("outA".into()),
                OutputTarget::Physical("outB".into())
            ]
        );
        assert_eq!(groups["in2"], vec![OutputTarget::Internal]);
    }
    #[test]
    fn skips_disabled_routes() {
        let mut r = route("in1", "outA", "physical");
        r.enabled = false;
        let groups = group_routes_by_input(&[r]);
        assert!(groups.is_empty());
    }
    #[test]
    fn diff_all_new_when_old_empty() {
        let old = RouteGroups::new();
        let mut new = RouteGroups::new();
        new.insert("in1".into(), vec![OutputTarget::Internal]);
        let d = diff_groups(&old, &new);
        assert_eq!(d.to_rebuild, vec!["in1".to_string()]);
        assert!(d.kept.is_empty());
        assert!(d.removed.is_empty());
    }
    #[test]
    fn diff_keeps_unchanged_rebuilds_changed_removes_gone() {
        let mut old = RouteGroups::new();
        old.insert("in1".into(), vec![OutputTarget::Physical("outA".into())]);
        old.insert("in2".into(), vec![OutputTarget::Internal]);
        old.insert("in3".into(), vec![OutputTarget::Internal]);
        let mut new = RouteGroups::new();
        new.insert("in1".into(), vec![OutputTarget::Physical("outB".into())]);
        new.insert("in2".into(), vec![OutputTarget::Internal]);
        let d = diff_groups(&old, &new);
        assert_eq!(d.to_rebuild, vec!["in1".to_string()]);
        assert_eq!(d.kept, vec!["in2".to_string()]);
        assert_eq!(d.removed, vec!["in3".to_string()]);
    }
    #[test]
    fn diff_treats_reordered_targets_as_equal() {
        let mut old = RouteGroups::new();
        old.insert(
            "in1".into(),
            vec![
                OutputTarget::Physical("outA".into()),
                OutputTarget::Physical("outB".into()),
            ],
        );
        let mut new = RouteGroups::new();
        new.insert(
            "in1".into(),
            vec![
                OutputTarget::Physical("outB".into()),
                OutputTarget::Physical("outA".into()),
            ],
        );
        let d = diff_groups(&old, &new);
        assert_eq!(d.kept, vec!["in1".to_string()]);
        assert!(d.to_rebuild.is_empty());
    }
}
